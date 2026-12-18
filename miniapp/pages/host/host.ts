import { ensureLogin, request } from '../../utils/api';
import { formatPrice, formatSlot, modeLabels, paymentLabels, statusLabels } from '../../utils/format';

interface HostResponse {
  items: any[];
  more: boolean;
}

const actionCopy: Record<string, { title: string; content: string; done: string }> = {
  confirmed: { title: '确认预约', content: '确认后会占用对应名额，并通知游客。', done: '已确认' },
  rejected: { title: '拒绝预约', content: '拒绝后如游客已付定金，将自动全额退款。', done: '已拒绝' },
  completed: { title: '标记完成', content: '确认这次到访已经完成。', done: '已完成' },
  cancelled: { title: '取消预约', content: '取消后释放名额；已付定金按规则退款。', done: '已取消' },
};

Page({
  data: {
    items: [] as any[],
    loading: true,
    error: '',
    needLogin: false,
    actioning: '',
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    this.setData({ loading: true, error: '' });
    try {
      const token = await ensureLogin();
      if (!token) {
        this.setData({ needLogin: true, loading: false });
        return;
      }
      const result = await request<HostResponse>('/api/mini/v1/host/bookings?page=1', { auth: true });
      const items = result.items.map(item => ({
        ...item,
        statusLabel: statusLabels[item.status] || item.status,
        modeLabel: modeLabels[item.mode] || item.mode,
        slotText: formatSlot(item.slot.date, item.slot.minute),
        priceText: formatPrice(item.priceFen),
        paymentLabel: paymentLabels[item.paymentStatus] || '',
        canConfirm: item.actions.includes('confirmed'),
        canReject: item.actions.includes('rejected'),
        canComplete: item.actions.includes('completed'),
        canCancel: item.actions.includes('cancelled'),
      }));
      this.setData({ items, loading: false, needLogin: false });
    } catch (error: any) {
      if (error.status === 401) this.setData({ needLogin: true, loading: false });
      else this.setData({ loading: false, error: error.message || '暂时无法加载经营预约。' });
    }
  },

  async login() {
    await ensureLogin();
    await this.load();
  },

  act(e: any) {
    const { id, status } = e.currentTarget.dataset;
    const copy = actionCopy[status];
    if (!copy) return;
    wx.showModal({
      title: copy.title,
      content: copy.content,
      success: async (res: any) => {
        if (!res.confirm) return;
        this.setData({ actioning: id + ':' + status });
        try {
          await request('/api/mini/v1/host/bookings/action', {
            method: 'POST',
            auth: true,
            data: { bookingId: id, status },
          });
          wx.showToast({ title: copy.done, icon: 'success' });
          await this.load();
        } catch (error: any) {
          wx.showToast({ title: error.message || '操作失败', icon: 'none' });
        } finally {
          this.setData({ actioning: '' });
        }
      },
    });
  },
});
