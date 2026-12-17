import Link from 'next/link';
import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {Shell} from '../../../shell';
import {EmailActionForm} from './email-action-form';
import '../../account.css';

export const metadata:Metadata={title:'邮箱与密码',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function EmailActionPage({params}:{params:Promise<{purpose:string}>}){
 const {purpose}=await params;
 if(purpose!=='verify'&&purpose!=='reset')notFound();
 return <Shell current="account"><div className="account-page"><h1>{purpose==='verify'?'确认邮箱地址':'找回密码'}</h1>
   <p className="muted">邮件服务尚未接通。当前不会发送验证或重置邮件。</p>
   <EmailActionForm purpose={purpose}/>
   <p className="account-actions"><Link className="text-link" href="/account">返回账户</Link></p>
 </div></Shell>;
}
