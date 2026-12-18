import { request } from '../../utils/api';

Page({
  data: {
    bookingId: '',
    score: 5,
    scores: [1, 2, 3, 4, 5],
    note: '',
    submitting: false,
    error: '',
  },

  onLoad(options: any) {
    this.setData({ bookingId: decodeURIComponent(options.bookingId || '') });
  },

  chooseScore(e: any) {
    this.setData({ score: Number(e.currentTarget.dataset.score) });
  },

  onNoteInput(e: any) {
    this.setData({ note: e.detail.value });
  },

  async submit() {
    if (this.data.submitting) return;
    const note = this.data.note.trim();
    if (note.length < 1 || note.length > 600) {
      this.setData({ error: '评价内容须为 1–600 字。' });
      return;
    }
    this.setData({ submitting: true, error: '' });
    try {
      await request('/api/mini/v1/reviews', {
        method: 'POST',
        auth: true,
        data: { bookingId: this.data.bookingId, score: this.data.score, note },
      });
      wx.showToast({ title: '评价已发布', icon: 'success' });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 600);
    } catch (error: any) {
      this.setData({ error: error.message || '评价提交失败，请稍后重试。' });
    } finally {
      this.setData({ submitting: false });
    }
  },
});