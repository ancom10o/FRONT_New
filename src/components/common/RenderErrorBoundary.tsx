import { Component, type ReactNode } from 'react';

export class RenderErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-sm font-semibold text-slate-800">Chưa thể hiển thị nội dung</h2>
      <p className="mt-2 text-sm text-slate-600">Vui lòng mở lại màn hình hoặc tải lại trang.</p>
      <button onClick={() => this.setState({ failed: false })} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Thử lại</button>
    </div>;
  }
}
