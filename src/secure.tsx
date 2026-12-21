import React,{useState} from 'react';
import {initializeApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {getDatabase,ref,get,onValue,runTransaction,type DatabaseReference} from 'firebase/database';
import App from './App';
import {CRITERIA_LIST} from './utils/scoring';
import type {AppState} from './utils/storage';
import {webKey} from './webKey';
const fb=initializeApp({apiKey:webKey, projectId:'trang-ec9ce',authDomain:'trang-ec9ce.firebaseapp.com',appId:'1:104747592686:web:f19c1db2c4d8e2a089fcff',databaseURL:'https://trang-ec9ce-default-rtdb.asia-southeast1.firebasedatabase.app'});
const auth=initializeAuth(fb,{persistence:inMemoryPersistence});
const db=getDatabase(fb),root=ref(db,'cn_nenep_data');
const lane=(g:number)=>ref(db,'phieu9a3/'+g);
const btn='rounded-lg bg-blue-700 text-white px-3 py-2 font-semibold disabled:opacity-50';
const field='p-3 rounded-xl border border-slate-300 bg-white text-slate-900 w-full';
export async function logout(){try{await signOut(auth)}finally{location.reload()}}
function sanitize(x:any){return JSON.parse(JSON.stringify(x,(k,v)=>['password','currentUserRole','currentAccountId','accounts'].includes(k)?undefined:v))}
function setup(raw:any):AppState{
 const a=sanitize(raw);
 if(!a?.metadata||!Array.isArray(a.students)||!a.students.length||!Array.isArray(a.weeks)||!a.weeks.length)throw Error('data');
 return {...a,weeklyRecords:a.weeklyRecords||{},weeklyRemarks:a.weeklyRemarks||{},morningDutyRecords:a.morningDutyRecords||[],afternoonRecords:a.afternoonRecords||[],accounts:[{role:'gvcn',id:'acc-gvcn',username:'GVCN',password:'',displayName:a.metadata.homeroomTeacher||'Giáo viên',title:'Giáo viên chủ nhiệm',avatarIcon:'GV'}],currentUserRole:'gvcn',currentAccountId:'acc-gvcn'};
}
async function transact(r:DatabaseReference,fn:(v:any)=>any,opt:{applyLocally:boolean}){
 let off=()=>{};
 try{
 await new Promise<void>((resolve,reject)=>{off=onValue(r,()=>resolve(),reject)});
 return await runTransaction(r,fn,opt);
 }finally{off()}
}
export async function saveClass(data:AppState,version:number){
 if(!data.students.length||!auth.currentUser)throw Error();
 const payload=sanitize(data);
 const t=await transact(root,old=>{
 if(!old?.appData || (old.updatedAt??0)!==version)return;
 return {...old,appData:payload,updatedAt:Math.max(Date.now(),version+1)};
 },{applyLocally:false});
 if(!t.committed)throw Error();
 return t.snapshot.val().updatedAt;
}
const codes=['','nhom1','nhom2','nhom3','nhom4','nhom5','nhom6','loptruong','lophoc','loptrattu','loplaodong'];
const labels=['','Nhóm 1','Nhóm 2','Nhóm 3','Nhóm 4','Nhóm 5','Nhóm 6','Lớp trưởng','Lớp phó học tập','Lớp phó trật tự','Lớp phó lao động'];
const sections=['monitorRemark','academicRemark','disciplineRemark','laborRemark'];
const roles=['monitorName','academicViceMonitorName','disciplineViceMonitorName','laborViceMonitorName'];
const ratings=['Tốt','Khá','Trung bình','Cần cố gắng'];
function Officer({g,sheet}:{g:number,sheet:any}){
 const [body,T]=useState<string>(sheet.entry?.body||''),[rating,A]=useState<string>(sheet.entry?.rating||''),[rev,V]=useState(sheet.entry?.rev||0),[busy,B]=useState(false),[msg,M]=useState('');
 const prompts=['Tổng kết tuần, việc cần cải thiện và đề xuất cho tuần tới.','Nhận xét truy bài, chuẩn bị bài và tham gia xây dựng bài.','Nhận xét chuyên cần, trật tự và việc thực hiện nội quy.','Nhận xét trực nhật, vệ sinh phòng học và bảo quản bàn ghế.'];
 async function send(){
 B(true);try{
 const t=await transact(ref(db,'phieu9a3/'+g+'/entry'),old=>(old?.rev||0)===rev?{sheet:sheet.id,body:body.trim(),rating:g===7?'Tổng kết':rating,rev:rev+1}:undefined,{applyLocally:false});
 if(!t.committed)throw Error();V(rev+1);M('Đã gửi giáo viên duyệt.');
 }catch{M('Chưa gửi được. Sao chép nội dung trước khi kiểm tra lại phiếu và quyền truy cập.')}finally{B(false)}
 }
 return <main className="max-w-xl mx-auto p-6 grid gap-4"><div className="flex justify-between"><b className="text-blue-700">9A3 • Tuần {sheet.week}</b><button onClick={logout}>Đăng xuất</button></div>
 <h1 className="text-2xl font-bold">{labels[g]}</h1><p>{prompts[g-7]} Không đưa thông tin riêng của bạn học vào báo cáo.</p>
 {g!==7&&<label>Xếp loại<select className={field} disabled={busy} value={rating} onChange={e=>{A(e.target.value);M('Chưa gửi thay đổi')}}><option value="">Chọn mức</option>{ratings.map(v=><option key={v}>{v}</option>)}</select></label>}
 <textarea className={field} placeholder="Nhập báo cáo tuần…" rows={8} maxLength={2000} disabled={busy} value={body} onChange={e=>{T(e.target.value);M('Chưa gửi thay đổi')}}/>
 <button className={btn} disabled={busy||!body.trim()||(g!==7&&!rating)} onClick={send}>Gửi giáo viên</button><p role="status">{msg}</p></main>
}
function mergeOfficer(data:AppState,g:number,entry:any){
 const week=data.currentWeekId,m:any=data.metadata;
 const prev=data.weeklyRemarks[week],off:any={...prev?.officerRemarks};
 sections.forEach((k,i)=>{if(!off[k])off[k]={authorName:m[roles[i]]||labels[i+7],...(i===0?{generalSummary:''}:{rating:'',content:''})}});
 off.teacherAdvice??={teacherName:m.homeroomTeacher||'GVCN',advice:'',isApproved:false};
 const key=sections[g-7];
 off[key]={...off[key],authorName:m[roles[g-7]]||off[key].authorName||labels[g],updatedAt:new Date().toISOString(),...(g===7?{generalSummary:entry.body}:{content:entry.body,rating:entry.rating})};
 const groups:any={...prev?.groupRemarks};
 for(let i=1;i<=6;i++)groups[i]??={groupId:i,leaderName:m.groupLeaders?.[i]||labels[i],pros:'',cons:'',exemplaryStudent:'',remindStudent:'',selfRating:'',updatedAt:''};
 return {...data,weeklyRemarks:{...data.weeklyRemarks,[week]:{...prev,groupRemarks:groups,officerRemarks:off}}}
}

export function Gate(){
 const [role,R]=useState(0),[busy,B]=useState(false),[error,E]=useState(''),[session,S]=useState<any>(null);
 async function login(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();E('');const f=new FormData(e.currentTarget);
 const typed=String(f.get('email')).trim().toLowerCase();
 const aliases=['gvcn','n1','n2','n3','n4','n5','n6','lt','ht','tt','ld'];
 const slot=aliases.indexOf(typed);
 const input=slot===0?(localStorage.getItem('9a3.gvcn.alias')||''):slot>0?codes[slot]:typed;
 if(!input){E('Máy này chưa ghi nhớ gvcn. Hãy đăng nhập bằng email giáo viên và chọn ghi nhớ trên máy riêng.');return}
 const addresses:string[]=["","thtrang0972+9a3n1@gmail.com","thtrang0972+9a3n2@gmail.com","thtrang0972+9a3n3@gmail.com","thtrang0972+9a3n4@gmail.com","thtrang0972+9a3n5@gmail.com","thtrang0972+9a3n6@gmail.com","thtrang0972+9a3lt@gmail.com","thtrang0972+9a3ht@gmail.com","thtrang0972+9a3tt@gmail.com","thtrang0972+9a3ld@gmail.com"];
 const match=input.match(/^nh[oó]m\s*([1-6])$/u);
 const group=match ? Number(match[1]) : Math.max(0,codes.indexOf(input),addresses.indexOf(input));
 if(!group && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input)){E('Nhập tên tài khoản lớp hoặc email giáo viên.');return}
 const email=group ? addresses[group] : input;
 if(!email){E('Tài khoản này chưa được cấp quyền.');return}
 R(group);B(true);
 try{
 await signInWithEmailAndPassword(auth,email,String(f.get('pw')));
 const raw=(await get(group?lane(group):root)).val();
 if(group){if(group>6 ? raw?.kind!==codes[group] : !raw?.roster)throw Error('empty');S(raw)}
 else {
 const initial=setup(raw?.appData);
 if(f.has('remember')) localStorage.setItem('9a3.gvcn.alias',email);
 S({initial,version:raw.updatedAt??0});
 }
 }catch(err:any){await signOut(auth).catch(()=>{});E(err.code==='auth/invalid-credential'?'Kiểm tra tên đăng nhập và mật khẩu.':err.code?.includes('api-key')?'Kiểm tra lại apiKey trong cấu hình ứng dụng web.':err.message==='empty'?'Chưa có phiếu. Nhờ giáo viên mở tuần cho tài khoản này.':'Chưa tải được dữ liệu. Kiểm tra mạng, tài khoản, UID trong Rules và dữ liệu lớp. Không ghi thay đổi.')}finally{B(false)}
 }
 if(session&&role>6)return <Officer g={role} sheet={session}/>;
 if(session)return role?<Leader g={role} sheet={session}/>:<App initial={session.initial} version={session.version}/>;
 return <main className="min-h-screen grid place-items-center bg-slate-100 p-5"><form onSubmit={login} className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-7 grid gap-4">
 <b className="text-blue-700 text-xs tracking-widest">TH & THCS PHƯỚC HƯNG</b><h1 className="text-2xl font-bold">Sổ nề nếp lớp 9A3</h1>
 <label>Tên đăng nhập<input className={field} type="text" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="n1–n6, lt, ht, tt, ld hoặc giáo viên"/></label>
 <input className={field} type="password" name="pw" autoComplete="current-password" required placeholder="Mật khẩu"/>
 {error&&<p role="alert" className="text-red-700">{error}</p>}<button className={btn} disabled={busy}>{busy?'Đang kiểm tra…':'Đăng nhập'}</button>
<label className="text-sm"><input type="checkbox" name="remember"/> Ghi nhớ email giáo viên để dùng gvcn trên máy riêng</label>
 {localStorage.getItem('9a3.gvcn.alias')&&<button type="button" onClick={()=>{localStorage.removeItem('9a3.gvcn.alias');location.reload()}}>Quên email giáo viên</button>}
 <small>Chỉ sử dụng tài khoản do giáo viên cấp. Phiên đăng nhập kết thúc khi tải lại trang.</small></form></main>
}
function counts(record:any){return Object.fromEntries(CRITERIA_LIST.map(c=>[c.key,Number(record?.[c.key]||0)]))}
const equal=(a:any,b:any)=>JSON.stringify(counts(a))===JSON.stringify(counts(b));
function Leader({g,sheet}:{g:number,sheet:any}){
 const [items,I]=useState<any>(sheet.entry?.items||sheet.base),[msg,M]=useState(''),[busy,B]=useState(false);
 const [rev,V]=useState(sheet.entry?.rev||0);
 async function send(){
 B(true);try{
 const t=await transact(ref(db,'phieu9a3/'+g+'/entry'),old=>(old?.rev||0)===rev?{sheet:sheet.id,items,rev:rev+1}:undefined,{applyLocally:false});
 if(!t.committed)throw Error();V(rev+1);M('Đã gửi. Chờ giáo viên duyệt.')}catch{M('Chưa gửi được. Kiểm tra quyền, kết nối và phiếu mới nhất.')}finally{B(false)}
 }
 return <main className="max-w-3xl m-auto p-5"><button className={btn+' float-right'} onClick={logout}>Đăng xuất</button><h1 className="text-2xl font-bold">Nhóm {g} • Tuần {sheet.week}</h1><p className="my-4">Chọn học sinh để nhập tổng số lượt của cả tuần. Kiểm tra lại trước khi gửi.</p>
 {Object.entries(sheet.roster).map(([id,n])=><details key={id} className="mb-2 p-4 border rounded-xl"><summary className="font-semibold cursor-pointer">{String(n)}</summary>
 {CRITERIA_LIST.map(c=><label className="flex items-center justify-between my-2" key={c.key}>{c.name}<input disabled={busy} type="number" min={0} max={999} className="border p-1 w-20" value={items[id]?.[c.key]??0} onFocus={e=>e.target.select()} onChange={e=>{const v=+e.target.value;if(Number.isInteger(v)&&v>=0&&v<=999){M('Chưa gửi thay đổi');I({...items,[id]:{...items[id],[c.key]:v}})}}}/></label>)}</details>)}
 <button className={btn} disabled={busy} onClick={send}>Gửi giáo viên</button> {msg}</main>
}
export function TeacherBar({data,change,dirty,busy,save,exit}:{data:AppState,change:React.Dispatch<React.SetStateAction<AppState>>,dirty:boolean,busy:boolean,save:()=>void,exit:()=>void}){
 const [g,G]=useState(1),[working,W]=useState(false);
 const week=data.currentWeekId;
 const members=data.students.filter(s=>s.groupId===g);
 const records=data.weeklyRecords[week]||{};
 async function manage(action:string){
 W(true);try{
 const snap=(await get(lane(g))).val();
 if(g>6){
 if(action==='open'){
 if(!confirm('Mở phiếu tuần '+week+' cho '+labels[g]+'? Phiếu cũ của chức vụ này sẽ được thay thế. Hãy kiểm tra đã duyệt trước khi tiếp tục.'))return;
 const r=await transact(lane(g),old=>old?.id===snap?.id&&old?.entry?.rev===snap?.entry?.rev?{id:crypto.randomUUID(),week,kind:codes[g]}:undefined,{applyLocally:false});
 if(!r.committed)throw Error();alert('Đã mở phiếu cho '+labels[g]);return;
 }
 const entry=snap?.entry;
 if(!entry||snap.week!==week||snap.kind!==codes[g]||entry.sheet!==snap.id){alert('Chưa có báo cáo đúng tuần và chức vụ.');return}
 if(typeof entry.body!=='string'||!entry.body.trim()||entry.body.length>2000||(g!==7&&!ratings.includes(entry.rating)))throw Error();
 if(confirm(labels[g]+' • Tuần '+week+' • '+entry.rating+'\n'+entry.body+'\nThay phần nhận xét của chức vụ này trong bản nháp? Sau đó chọn Lưu Firebase.'))change(mergeOfficer(data,g,entry));
 return;
 }
 if(action==='open'){
 if(!members.length||!confirm('Mở phiếu nhóm '+g+' cho tuần '+week+'? Phiếu đang có của nhóm sẽ được thay thế. Chỉ tiếp tục khi đã xử lý phiếu cũ.'))return;
 const sheet={id:crypto.randomUUID(),week,roster:Object.fromEntries(members.map(s=>[s.id,s.name])),base:Object.fromEntries(members.map(s=>[s.id,counts(records[s.id])]))};
 const res=await transact(lane(g),old=>old?.id===snap?.id&&old?.entry?.rev===snap?.entry?.rev?sheet:undefined,{applyLocally:false});
 if(!res.committed)throw Error();alert('Đã mở phiếu nhóm '+g);return;
 }
 if(!snap?.entry||snap.week!==week||snap.entry.sheet!==snap.id){alert('Chưa có phiếu gửi đúng tuần đang chọn.');return}
 const next={...records},diff:string[]=[];
 for(const s of members){
 const incoming=snap.entry.items?.[s.id];
 if(!incoming||snap.roster[s.id]!==s.name||!equal(records[s.id],snap.base[s.id]))throw Error();
 for(const c of CRITERIA_LIST){
 const v=incoming[c.key];if(!Number.isInteger(v)||v<0||v>999)throw Error();
 const prev=counts(records[s.id])[c.key];if(prev!==v)diff.push(s.name+' • '+c.name+' '+prev+' → '+v)}
 next[s.id]={...records[s.id],studentId:s.id,...counts(incoming)};
 }
 if(!diff.length){alert('Không có thay đổi.');return}
 if(confirm(diff.join('\n')+'\nNhập các thay đổi vào bản nháp? Sau đó bấm Lưu Firebase.'))change({...data,weeklyRecords:{...data.weeklyRecords,[week]:next}});
 }catch{alert('Không áp dụng được. Kiểm tra quyền, dữ liệu đã thay đổi hoặc phiếu không hợp lệ.')}finally{W(false)}
 }
 return <div className="flex flex-wrap items-center gap-2 bg-slate-900 text-white text-sm p-3">
 <b>{busy?'Đang lưu…':dirty?'Có thay đổi chưa lưu':'Sổ giáo viên'}</b>
 <button disabled={!dirty||busy||working} className={btn} onClick={save}>Lưu Firebase</button>
 <select className="bg-white text-slate-900 p-2 rounded" disabled={working} value={g} onChange={e=>G(+e.target.value)}>{codes.slice(1).map((_,i)=>i+1).map(x=><option key={x} value={x}>{labels[x]}</option>)}</select>
 <button className={btn} disabled={busy||dirty||working} onClick={()=>manage('open')}>Mở phiếu tuần {week}</button>
 <button className={btn} disabled={busy||dirty||working} onClick={()=>manage('review')}>Duyệt phiếu</button>
 <button className="ml-auto underline" onClick={exit}>Đăng xuất</button></div>
}
