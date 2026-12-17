import type { Metadata } from 'next';
import { Shell } from '../shell';
import { HostForm } from './host-form';
export const metadata:Metadata={title:'开放我的厨房'};
export default function HostPage() {
  return <Shell current="host"><div className="host-page">
    <h1>开放我的厨房</h1>
    <p className="muted">先介绍你家平时怎么做饭，再准备五类照片。每类至少一张，资料齐全后才能送审。</p>
    <HostForm/>
  </div></Shell>;
}
