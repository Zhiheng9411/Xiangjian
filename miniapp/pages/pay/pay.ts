import { request } from '../../utils/api';
import { countdown, formatPrice } from '../../utils/format';

Page({
  data: {
    bookingId: '',
    payment: null as any,
    amountText: '',
    refundedText: '',
    deadlineText: '',
    loading: true,
    paying: false,
    error: '',
  },

  timer: 0 as unknown as ReturnType<typeof setInterval>,

  onLoad(options: any) {
    const bookingId = decodeURIComponent(options.bookingId || '');
    this.setData({ bookingId });
    this.load();
    this.timer = setInterval(() => this.tick(), 1000);
  },

  onUnload() {
    if (this.timer) clearInterval(this.timer);
  },

  tick() {
    const payment = this.data.payment;
    if (!payment || payment.status !== 'pending') return;
    this.setData({ deadlineText: countdown(payment.expiresAt) });
  },

  async load() {
    if (!this.data.bookingId) {
      this.setData({ loading: false, error: '缺少预约编号。' });
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const result = await request<{ payment: any }>(
        '/api/mini/v1/bookings/' + encodeURIComponent(this.data.bookingId) + '/payment',
        { auth: true }
      );
      if (!result.payment) {
        this.setData({ loading: false, error: '这家厨房当前不需要定金。' });
        return;
      }
      this.setData({
        payment: result.payment,
        amountText: formatPrice(result.payment.amountFen),
        refundedText: formatPrice(result.payment.refundedFen || 0),
        deadlineText: countdown(result.payment.expiresAt),
        loading: false,
      });
    } catch (error: any) {
      this.setData({ loading: false, error: error.message || '暂时无法加载支付单。' });
    }
  },

  async mockPay() {
    if (this.data.paying) return;
    this.setData({ paying: true, error: '' });
    try {
      await request(
        '/api/mini/v1/bookings/' + encodeURIComponent(this.data.bookingId) + '/payment',
        { method: 'POST', auth: true, data: {} }
      );
      wx.showToast({ title: '模拟支付成功', icon: 'success' });
      await this.load();
      setTimeout(() => wx.redirectTo({ url: '/pages/trips/trips' }), 800);
    } catch (error: any) {
      this.setData({ error: error.message || '支付失败，请稍后重试。' });
    } finally {
      this.setData({ paying: false });
    }
  },

  openTrips() {
    wx.redirectTo({ url: '/pages/trips/trips' });
  },
});
