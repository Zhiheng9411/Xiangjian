import assert from 'node:assert/strict';
import test from 'node:test';
import {integrationStatus,unavailable,readWechatConfig,authorizationUrl,readSmsConfig,mainlandMobile} from '../lib/server/providers/auth-integrations.ts';
const callerState='QAEK0EW6_bBy372RwqXZu7PyGX8rDPqRPmAUYzCVHnc';
const appId='wxabc123abc123abc1';
const complete={SITE_URL:'https://example.test',XJ_WECHAT_WEB_APP_ID:appId,XJ_WECHAT_WEB_APP_SECRET:'a'.repeat(32),
  XJ_WECHAT_OA_APP_ID:appId,XJ_WECHAT_OA_APP_SECRET:'b'.repeat(32),
  XJ_SMS_PROVIDER:'aliyun',XJ_SMS_SIGN_NAME:'测试签名',
  XJ_SMS_OTP_TEMPLATE:'SMS_123456',XJ_SMS_NOTIFY_TEMPLATE:'SMS_654321'};
test('capabilities fail closed and do not claim activation',async()=>{
 const statuses=integrationStatus();
 for(const item of Object.values(statuses)) assert.equal(item.enabled,false);
 for(const credential of Object.values(complete)) assert.ok(!JSON.stringify(statuses).includes(credential));
 for(const endpoint of ['wechat_start','wechat_callback','sms_request','sms_verify']){
  const resp=unavailable(endpoint);
  assert.equal(resp.status,503);
  assert.equal(resp.headers.get('set-cookie'),null);
  assert.equal(resp.headers.get('location'),null);
  assert.equal(resp.headers.get('cache-control'),'no-store');
  assert.equal((await resp.json()).code,'integration_disabled');
 }
});
test('website QR and official account use separate provider paths and scopes',()=>{
 const web=readWechatConfig('website_qr',complete), oa=readWechatConfig('official_account_web',complete);
 const codeUrl=authorizationUrl(web,callerState), oaUrl=authorizationUrl(oa,callerState);
 assert.equal(codeUrl.origin,'https://open.weixin.qq.com');
 assert.equal(codeUrl.pathname,'/connect/qrconnect');
 assert.equal(codeUrl.searchParams.get('scope'),'snsapi_login');
 assert.equal(oaUrl.pathname,'/connect/oauth2/authorize');
 assert.equal(oaUrl.searchParams.get('scope'),'snsapi_base');
 assert.equal(oaUrl.hash,'#wechat_redirect');
 assert.equal(oaUrl.searchParams.get('state'),callerState);
 assert.equal(codeUrl.searchParams.get('redirect_uri'),'https://example.test/api/auth/integrations/wechat/callback/website_qr');
 assert.equal(oaUrl.searchParams.get('redirect_uri'),'https://example.test/api/auth/integrations/wechat/callback/official_account_web');
 for(const url of [codeUrl,oaUrl]) assert.equal(url.searchParams.has('secret'),false);
});
test('missing or mixed credentials, unsafe origin, and guessable state are rejected',()=>{
 assert.equal(readWechatConfig('website_qr',{...complete,XJ_WECHAT_WEB_APP_SECRET:''}),null);
 assert.throws(()=>readWechatConfig('website_qr',{...complete,SITE_URL:'http://example.test'}));
 assert.throws(()=>readWechatConfig('website_qr',{...complete,SITE_URL:'https://user@example.test/path'}));
 assert.throws(()=>authorizationUrl(readWechatConfig('website_qr',complete),'guessable'));
});
test('OTP and transaction notifications require separate SMS templates',()=>{
 assert.equal(readSmsConfig(complete).otpTemplate,'SMS_123456');
 assert.equal(readSmsConfig({...complete,XJ_SMS_OTP_TEMPLATE:''}),null);
 assert.throws(()=>readSmsConfig({...complete,XJ_SMS_NOTIFY_TEMPLATE:'SMS_123456'}));
 assert.equal(mainlandMobile(' 13800000000 '),'+8613800000000');
 assert.equal(mainlandMobile('+8613800000000'),'+8613800000000');
 assert.equal(mainlandMobile('+4413800000000'),null);
});
