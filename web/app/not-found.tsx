import Link from 'next/link';
import { Shell } from './shell';
export default function NotFound() {
  return <Shell current="find"><div className="empty"><h1>没有找到这家厨房</h1>
    <p>链接可能已失效，可以回列表看看其他厨房。</p>
    <Link className="text-link" href="/kitchens">返回厨房列表</Link>
  </div></Shell>;
}
