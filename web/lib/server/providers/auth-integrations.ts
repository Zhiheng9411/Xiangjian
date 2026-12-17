// Server-side contracts only. No provider calls, automatic linking, or session creation.
type Environment = Readonly<Record<string,string|undefined>>;

export type WechatChannel='website_qr'|'official_account_web';
type WechatScope='snsapi_login'|'snsapi_base'|'snsapi_userinfo';
type OAuthFlow='sign_in'|'link';
type Application = Readonly<{appId:string;appSecret:string;redirectUri:string}>;
export type WechatConfig=
 | (Application & {channel:'website_qr';scope:'snsapi_login'})
 | (Application & {channel:'official_account_web';scope:'snsapi_base'|'snsapi_userinfo'});

export type WechatIdentity=Readonly<{
  channel:WechatChannel;
  appId:string;
  openId:string;
  unionId?:string;
}>;
export type WechatStateRecord=Readonly<{
  stateDigest:string; browserBindingDigest:string; channel:WechatChannel;
  appId:string; redirectUri:string; flow:OAuthFlow; subjectUserId?:string;
  nextPath:string; expiresAt:Date;
}>;
export interface WechatStateStore {
  save(record:WechatStateRecord):Promise<void>;
  // Verify expiry, binding, channel, and conditionally consume in one DB operation.
  consume(match:Pick<WechatStateRecord,'stateDigest'|'browserBindingDigest'|'channel'|'appId'|'redirectUri'>):Promise<WechatStateRecord|null>;
}
export interface WechatAdapter {
  authorizationUrl(config:WechatConfig,state:string):URL;
  // Accept only trust-bound, already consumed callback state; look up identity at WeChat
  // server-to-server using code, never a browser-supplied openId/unionId.
  exchangeAuthorizationCode(input:{code:string; config:WechatConfig; consumedState:WechatStateRecord}):Promise<WechatIdentity>;
}

export type MobileNumber=`+86${string}`;
export type SmsPurpose='sign_in'|'verify_phone';
export type SmsDeliveryReceipt=Readonly<{providerRequestId:string;acceptedForDelivery:boolean}>;
export type SmsConfig=Readonly<{provider:'aliyun';signName:string;otpTemplate:string;notificationTemplate:string}>;
export type SmsChallenge=Readonly<{
  id:string;purpose:SmsPurpose;mobile:MobileNumber;browserBindingDigest:string;
  subjectUserId?:string;codeDigest:string;expiresAt:Date;maxAttempts:number;
}>;
export interface SmsChallengeStore {
  create(challenge:SmsChallenge):Promise<void>;
  // Safely compare digests (keyed, not plain SHA-256 of low-entropy OTP),
  // count failures, verify restrictions and consume on a match atomically.
  tryConsume(input:Pick<SmsChallenge,'id'|'purpose'|'mobile'|'browserBindingDigest'|'subjectUserId'|'codeDigest'>):
    Promise<'accepted'|'rejected'>;
}
export interface SmsAdapter {
  // Caller applies throttles to IP, recipient, purpose and budget before send.
  sendVerification(input:{requestId:string;mobile:MobileNumber;purpose:SmsPurpose;code:string}):Promise<SmsDeliveryReceipt>;
  // Only from a verified server-side event and a pre-approved template, not public free-form text.
  sendBookingNotice(input:{eventId:string;mobile:MobileNumber;bookingRef:string;
    status:'confirmed'|'cancelled'|'completed'}):Promise<SmsDeliveryReceipt>;
}

function origin(input?:string):URL {
  let parsed:URL;
  try { parsed=new URL(input||''); }
  catch { throw new Error('WeChat OAuth requires a configured HTTPS SITE_URL origin'); }
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)
    throw new Error('WeChat OAuth requires an HTTPS SITE_URL origin without credentials, path, query or fragment');
  return parsed;
}
export function readWechatConfig(channel:WechatChannel,env:Environment=process.env):WechatConfig|null {
  const web=channel==='website_qr';
  const appId=(web?env.XJ_WECHAT_WEB_APP_ID:env.XJ_WECHAT_OA_APP_ID)?.trim();
  const appSecret=(web?env.XJ_WECHAT_WEB_APP_SECRET:env.XJ_WECHAT_OA_APP_SECRET)?.trim();
  if(!appId||!appSecret)return null;
  if(!/^wx[a-zA-Z0-9]{16}$/.test(appId)||!/^[a-zA-Z0-9]{32}$/.test(appSecret))
    throw new Error('Invalid WeChat OAuth application configuration');
  const app={appId,appSecret,redirectUri:new URL('/api/auth/integrations/wechat/callback/'+channel,origin(env.SITE_URL)).href};
  if(web) return {...app,channel:'website_qr',scope:'snsapi_login'};
  const scope=env.XJ_WECHAT_OA_SCOPE?.trim()||'snsapi_base';
  if(scope!=='snsapi_base'&&scope!=='snsapi_userinfo')throw new Error('Invalid official-account OAuth scope configured');
  return {...app,channel:'official_account_web',scope};
}
export function authorizationUrl(config:WechatConfig,state:string):URL {
  // Caller must generate cryptographically random state, bind/store it server-side, and consume once.
  if(!/^[A-Za-z0-9_-]{32,64}$/.test(state))throw new Error('Invalid OAuth state format');
  const isWebsite=config.channel==='website_qr';
  const url=new URL(isWebsite?'/connect/qrconnect':'/connect/oauth2/authorize','https://open.weixin.qq.com');
  const scope:WechatScope=config.scope;
  url.search=new URLSearchParams({appid:config.appId,redirect_uri:config.redirectUri,response_type:'code',scope,state}).toString();
  if(!isWebsite)url.hash='wechat_redirect';
  return url;
}
export function mainlandMobile(input:unknown):MobileNumber|null {
  if(typeof input!=='string')return null;
  const phone=input.trim();
  const match=/^(?:\+86)?(1[3-9][0-9]{9})$/.exec(phone);
  return match?`+86${match[1]}`:null;
}
export function readSmsConfig(env:Environment=process.env):SmsConfig|null {
  const provider=env.XJ_SMS_PROVIDER?.trim(), signName=env.XJ_SMS_SIGN_NAME?.trim();
  const otpTemplate=env.XJ_SMS_OTP_TEMPLATE?.trim(), notificationTemplate=env.XJ_SMS_NOTIFY_TEMPLATE?.trim();
  if(!provider||!signName||!otpTemplate||!notificationTemplate)return null;
  if(provider!=='aliyun'||!/^SMS_[0-9]+$/.test(otpTemplate)||!/^SMS_[0-9]+$/.test(notificationTemplate)
      ||otpTemplate===notificationTemplate)throw new Error('Invalid SMS provider or template configuration');
  // Provider authentication belongs in the future backend SDK credential chain, never this DTO.
  return {provider,signName,otpTemplate,notificationTemplate};
}

type DisabledEndpoint='wechat_start'|'wechat_callback'|'sms_request'|'sms_verify';
export function integrationStatus() {
  return {
    wechatWebsiteQr:{enabled:false,reason:'not_connected'},
    wechatOfficialAccountOAuth:{enabled:false,reason:'not_connected'},
    wechatOfficialAccountFollow:{enabled:false,reason:'not_authentication'},
    smsVerification:{enabled:false,reason:'not_connected'},
    smsNotifications:{enabled:false,reason:'not_connected'},
  } as const;
}
export function unavailable(endpoint:DisabledEndpoint):Response {
  // Deliberately no switches: credentials are insufficient to enable an unverified flow.
  // In particular, callback reads no query claims and can never create a session.
  return Response.json({code:'integration_disabled',error:'此渠道尚未接通，请使用邮箱登录。',endpoint},
    {status:503,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}
