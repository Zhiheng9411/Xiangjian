import { ensureLogin, getToken, logout, request } from '../../utils/api';
import { countdown, formatPrice, formatSlot, modeLabels, paymentLabels, statusLabels } from '../../utils/format';

interface TripResponse {
  items: any[];
  more: boolean;
}

Page({
  data: {
    items: [] as any[],
    page: 1,
    more: false,
    loading: true,
    error: '',
    needLogin: false,
    actioning: '',
    host: false,
  },

  onShow() {
    this.load(true);
  },

  onPullDownRefresh() {
    this.load(true).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.more && !this.data.loading) this.load(false);
  },

  async load(reset: boolean) {
    if (!getToken()) {
      this.setData({ needLogin: true, loading: false, items: [], more: false, error: '' });
      return;
    }
    const page = reset ? 1 : this.data.page + 1;
    this.setData({ loading: true, error: '', needLogin: false });
    try {
      const result = await request<TripResponse>('/api/mini/v1/bookings?page=' + page, { auth: true });
      const mapped = result.items.map(trip => ({
        ...trip,
        statusLabel: statusLabels[trip.status] || trip.status,
        modeLabel: modeLabels[trip.mode] || trip.mode,
        slotText: formatSlot(trip.slot.date, trip.slot.minute),
        priceText: formatPrice(trip.priceFen),
        depositText: trip.depositFen ? formatPrice(trip.depositFen) : '',
        paymentLabel: paymentLabels[trip.paymentStatus] || '',
        deadlineText: trip.payDeadline ? countdown(trip.payDeadline) : '',
      }));
      this.setData({
        items: reset ? mapped : this.data.items.concat(mapped),
        page,
        more: result.more,
        loading: false,
      });
      if (reset) this.loadHostFlag();
    } catch (error: any) {
      if (error.status === 401) {
        this.setData({ needLogin: true, loading: false, items: [], more: false, error: '' });
      } else {
        this.setData({ loading: false, error: error.message || '暂时无法加载预约。' });
      }
    }
  },

  async login() {
    this.setData({ loading: true, error: '' });
    try {
      await ensureLogin();
      await this.load(true);
    } catch (error: any) {
      this.setData({ loading: false, error: error.message || '登录失败，请重试。' });
    }
  },

  async doLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新微信登录才能查看预约。',
      success: async (res: any) => {
        if (!res.confirm) return;
        await logout();
        this.setData({ items: [], needLogin: true, more: false, page: 1 });
      },
    });
  },

  cancelTrip(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '取消预约',
      content: '确认取消这条预约吗？已确认的时段会释放给其他游客。',
      confirmText: '确认取消',
      success: async (res: any) => {
        if (!res.confirm) return;
        this.setData({ actioning: id });
        try {
          await request('/api/mini/v1/bookings', {
            method: 'PATCH',
            auth: true,
            data: { bookingId: id, status: 'cancelled' },
          });
          wx.showToast({ title: '已取消', icon: 'success' });
          await this.load(true);
        } catch (error: any) {
          wx.showToast({ title: error.message || '取消失败', icon: 'none' });
        } finally {
          this.setData({ actioning: '' });
        }
      },
    });
  },

  async loadHostFlag() {
    try {
      const session = await request<{ host: boolean }>('/api/mini/v1/auth/session', { auth: true });
      this.setData({ host: !!session.host });
    } catch {
      this.setData({ host: false });
    }
  },

  goPay(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/pay/pay?bookingId=' + encodeURIComponent(id) });
  },

  openHost() {
    wx.navigateTo({ url: '/pages/host/host' });
  },

  openReview(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/review/review?bookingId=' + encodeURIComponent(id) });
  },

  openKitchen(e: any) {
    const slug = e.currentTarget.dataset.slug;
    if (slug) wx.navigateTo({ url: '/pages/kitchen/kitchen?slug=' + encodeURIComponent(slug) });
  },

  openIndex() {
    wx.redirectTo({ url: '/pages/index/index' });
  },
});