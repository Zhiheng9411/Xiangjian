// Server-side boundary only. This module makes no requests and never handles credentials.
export type Channel = 'wechat_jsapi' | 'wechat_h5' | 'wechat_native' | 'alipay_wap';
export type PaymentState = 'pending' | 'paid' | 'closed' | 'refund_pending' | 'refunded';
export type Money = Readonly<{currency:'CNY'; amountFen:number}>;
export type PaymentOrder = Readonly<{
  bookingId: string; orderNo: string; channel: Channel;
  amount: Money; expiresAt: string;
}>;
export type Checkout =
  | { kind:'redirect'; url:string }
  | { kind:'qr'; providerPayload:string }
  | { kind:'wechat_jsapi'; parameters:Readonly<{
      appId:string; timeStamp:string; nonceStr:string; package:string; signType:string; paySign:string;
    }> };
export type PaymentSnapshot = Readonly<{orderNo:string; providerTradeId?:string; amount:Money; state:PaymentState}>;
export type Refund = Readonly<{orderNo:string; refundNo:string; amount:Money}>;
export type RefundSnapshot = Readonly<{refundNo:string; state:'pending'|'refunded'|'failed'}>;

export interface PaymentProvider {
  create(order: PaymentOrder): Promise<Checkout>;
  lookup(orderNo: string): Promise<PaymentSnapshot>;
  close(orderNo: string): Promise<void>;
  refund(refund: Refund): Promise<RefundSnapshot>;
  lookupRefund(refundNo: string): Promise<RefundSnapshot>;
  // Return only authenticated provider data. No database writes here.
  verifyNotification(rawBody: Uint8Array, headers: Headers): Promise<PaymentSnapshot|RefundSnapshot>;
}

export function cny(amountFen:number): Money {
  if(!Number.isSafeInteger(amountFen)||amountFen<=0) throw new RangeError('Expected a positive CNY amount in integer fen');
  return Object.freeze({currency:'CNY',amountFen});
}

// No environment flag turns on checkout in this review version. Integration is explicit.
export const checkoutEnabled = false;
