import React,{useState} from 'react';
import {initializeApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {serverTimestamp,update,set,getDatabase,ref,get,onValue,runTransaction,type DatabaseReference} from 'firebase/database';
import App from './App';
import {Trophy,TableProperties,Clock,SunMoon,BarChart3,MessageSquare,GraduationCap,Calendar} from "lucide-react";
import {calculateStudentScore,calculateGroupSummaries,CRITERIA_LIST} from './utils/scoring';
import type {AppState} from './utils/storage';
import {webKey} from './webKey';
const fb=initializeApp({apiKey:webKey, projectId:'trang-ec9ce',authDomain:'trang-ec9ce.firebaseapp.com',appId:'1:104747592686:web:f19c1db2c4d8e2a089fcff',databaseURL:'https://trang-ec9ce-default-rtdb.asia-southeast1.firebasedatabase.app'});
const auth=initializeAuth(fb,{persistence:inMemoryPersistence});
const db=getDatabase(fb),root=ref(db,'cn_nenep_data');

const btn='rounded-lg bg-blue-700 text-white px-3 py-2 font-semibold disabled:opacity-50';
const field='p-3 rounded-xl border border-slate-300 bg-white text-slate-900 w-full';
export async function logout(){try{await signOut(auth)}finally{location.reload()}}
function sanitize(x:any){return JSON.parse(JSON.stringify(x,(k,v)=>['password','currentUserRole','currentAccountId','accounts'].includes(k)?undefined:v))}
function setup(raw:any):AppState{
 const a=sanitize(raw);
 if(!a?.metadata||!Array.isArray(a.students)||!a.students.length||!Array.isArray(a.weeks)||!a.weeks.length)throw Error('data');
 for(const item of Object.values<any>(a.weeklyRemarks||{})){
 if(!item)continue;
 const off=item.officerRemarks??={};
 sections.forEach((key,i)=>{off[key]={authorName:a.metadata[roles[i]]||labels[i+7],updatedAt:'',...(i?{rating:'',content:''}:{generalSummary:''}),...off[key]}});
 off.teacherAdvice??={teacherName:a.metadata.homeroomTeacher||'GVCN',advice:'',isApproved:false,updatedAt:''};
 item.groupRemarks??={};
 for(let i=1;i<=6;i++)item.groupRemarks[i]??={groupId:i,leaderName:a.metadata.groupLeaders?.[i]||labels[i],pros:'',cons:'',exemplaryStudent:'',remindStudent:'',selfRating:'',updatedAt:''}
 }
 return {...a,weeklyRecords:a.weeklyRecords||{},weeklyRemarks:a.weeklyRemarks||{},morningDutyRecords:a.morningDutyRecords||[],afternoonRecords:a.afternoonRecords||[],accounts:[{role:'gvcn',id:'acc-gvcn',username:'GVCN',password:'',displayName:a.metadata.homeroomTeacher||'Giáo viên',title:'Giáo viên chủ nhiệm',avatarIcon:'GV'}],currentUserRole:'gvcn',currentAccountId:'acc-gvcn'};
}
async function transact(r:DatabaseReference,fn:(v:any)=>any,opt:{applyLocally:boolean}){
 let off=()=>{};
 try{
 await new Promise<void>((resolve,reject)=>{off=onValue(r,()=>resolve(),reject)});
 return await runTransaction(r,fn,opt);
 }finally{off()}
}
export async function saveClass(data:AppState,version:number,saved:AppState){
 if(!data.students.length||!auth.currentUser)throw Error();
 const payload=sanitize(data);
 const t=await transact(root,old=>{
 if(!old?.appData || !same(old.appData.weeklyRecords||{},saved.weeklyRecords)||!same(setup(old.appData).weeklyRemarks,saved.weeklyRemarks)|| (old.updatedAt??0)!==version)return;
 return {...old,appData:payload,updatedAt:Math.max(Date.now(),version+1)};
 },{applyLocally:false});
 if(!t.committed)throw Error('Có dữ liệu mới trên Firebase. Tải bản sao sổ trước khi đối chiếu.');
 return t.snapshot.val().updatedAt;
}
const codes=['','nhom1','nhom2','nhom3','nhom4','nhom5','nhom6','loptruong','lophoc','loptrattu','loplaodong'];
const labels=['','Nhóm 1','Nhóm 2','Nhóm 3','Nhóm 4','Nhóm 5','Nhóm 6','Lớp trưởng','Lớp phó học tập','Lớp phó trật tự','Lớp phó lao động'];
const sections=['monitorRemark','academicRemark','disciplineRemark','laborRemark'];
const roles=['monitorName','academicViceMonitorName','disciplineViceMonitorName','laborViceMonitorName'];
const ratings=['Tốt','Khá','Trung bình','Cần cố gắng'];
type Patch=Record<string,any>
function useAuto(){
 const pending=React.useRef<Patch>({}),sending=React.useRef(false),timer=React.useRef<number>(0);
 const [state,setState]=useState(''),connection=useLive('.info/connected');
 const busy=()=>sending.current||Object.keys(pending.current).length>0;
 async function flush(){
 clearTimeout(timer.current);
 if(sending.current||!busy())return;
 const data=pending.current;pending.current={};sending.current=true;setState('saving');
 try{
 await update(ref(db),data);sending.current=false;
 if(busy())void flush();else setState('saved')
 }catch{
 sending.current=false;pending.current={...data,...pending.current};setState('error')
 }
 }
 function push(p:Patch){
 pending.current={...pending.current,...p};setState('saving');clearTimeout(timer.current);
 timer.current=window.setTimeout(flush,600)
 }
 React.useEffect(()=>{
 function warn(e:BeforeUnloadEvent){if(busy()){e.preventDefault();e.returnValue='';void flush()}}
 function hide(){if(document.hidden)void flush()}
 window.addEventListener('beforeunload',warn);document.addEventListener('visibilitychange',hide);
 return ()=>{window.removeEventListener('beforeunload',warn);document.removeEventListener('visibilitychange',hide)}
 },[]);
 function leave(){
 if(!busy())return true;
 void flush();alert('Chưa lưu xong. Giữ trang mở và chờ thông báo Đã lưu.');return false
 }
 const text=connection.v===false?(busy()?'Mất mạng • Chưa lưu, giữ trang mở':'Đang kết nối…'):state==='saving'?'Đang lưu…':state==='saved'?'✓ Đã lưu vào sổ':state==='error'?'Chưa lưu. Kiểm tra khóa tuần và quyền nhập.':'Tự động lưu khi nhập';
 return {push,leave,busy,bar:<div role="status" className={'sticky top-0 z-30 rounded-lg p-3 font-semibold mb-3 '+(state==='error'||connection.v===false?'bg-amber-100 text-amber-900':'bg-emerald-100 text-emerald-900')}>{text} {state==='error'&&<button className={btn} onClick={flush}>Thử lại</button>}</div>}
}
function Officer({g,sheet}:{g:number,sheet:any}){
 const [body,T]=useState<string>(sheet.entry.body),[rating,A]=useState<string>(sheet.entry.rating);
 const path=officerPath(sheet.week,g)+'/';
 const prompts=['Tổng kết tuần và đề xuất cho tuần tới.','Nhận xét truy bài, chuẩn bị bài và phát biểu.','Nhận xét chuyên cần và trật tự.','Nhận xét trực nhật và vệ sinh lớp.'];
 return <main className="max-w-xl mx-auto p-5 grid gap-4"><h2 className="text-xl font-bold">{labels[g]}</h2>
 <p>{prompts[g-7]} Tránh ghi thông tin riêng tư.</p>
 {g!==7&&<label>Xếp loại<select className={field} value={rating} onChange={e=>{A(e.target.value);sheet.write({[path+'rating']:e.target.value})}}><option disabled value="">Chọn mức</option>{ratings.map(v=><option key={v}>{v}</option>)}</select></label>}
 <textarea className={field} placeholder="Nhập nhận xét tuần…" rows={7} maxLength={2000} value={body} onChange={e=>{const v=e.target.value;T(v);if(v.trim())sheet.write({[path+(g===7?'generalSummary':'content')]:v.trim()})}}/>
 {!body.trim()&&<p>Để trống sẽ giữ nội dung đã lưu. Nhập “Không có” nếu cần thay nội dung cũ.</p>}</main>
}
export function Gate(){
 const [role,R]=useState(0),[busy,B]=useState(false),[error,E]=useState(''),[session,S]=useState<any>(null);
 async function login(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();E('');const f=new FormData(e.currentTarget);
 if(busy)return;
 const entry=String(f.get('email')).trim().toLowerCase();
 const reviewerEmail='thtrang0972+thamdinh@gmail.com';
 const typed=entry==='thamdinh'?reviewerEmail:entry;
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
 const loginResult=await signInWithEmailAndPassword(auth,email,String(f.get('pw')));
 if(loginResult.user.uid==='BTkDbuYqJSZn5vXtMKCNMmYAx8u2'){S({reviewOnly:true});B(false);return}
 if(email===reviewerEmail){await signOut(auth);E('UID thẩm định chưa khớp.');B(false);return}
 const raw=group?null:(await get(root)).val();
 if(group)S({ready:true})
 else {
 const initial=setup(raw?.appData);
 if(f.has('remember')) localStorage.setItem('9a3.gvcn.alias',email);
 S({initial,version:raw.updatedAt??0});
 }
 }catch(err:any){await signOut(auth).catch(()=>{});E(err.code==='auth/invalid-credential'?'Sai tài khoản hoặc mật khẩu. Kiểm tra mật khẩu riêng của tài khoản này và tắt tự điền.':err.code?.includes('api-key')?'Kiểm tra lại apiKey trong cấu hình ứng dụng web.':err.message==='empty'?'Chưa có dữ liệu.':'Chưa tải được dữ liệu. Kiểm tra mạng, tài khoản, UID trong Rules và dữ liệu lớp. Không ghi thay đổi.')}finally{B(false)}
 }
 if(session?.reviewOnly)return <ReviewDemo/>;
 if(session&&role)return <StudentWeek g={role}/>;
 if(session)return role?<Leader g={role} sheet={session}/>:<App initial={session.initial} version={session.version}/>;
 return <main className="min-h-screen grid place-items-center bg-slate-100 p-5"><form onSubmit={login} className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-7 grid gap-4">
 <b className="text-blue-700 text-xs tracking-widest">TH & THCS PHƯỚC HƯNG</b><h1 className="text-2xl font-bold">Sổ nề nếp lớp 9A3</h1>
 <label>Tên đăng nhập<input className={field} type="text" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="n1–n6, lt, ht, tt, ld hoặc giáo viên"/></label>
 <input autoComplete="current-password" className={field} type="password" name="pw" required placeholder="Mật khẩu"/>
 {error&&<p role="alert" className="text-red-700">{error}</p>}<button className={btn} disabled={busy}>{busy?'Đang kiểm tra…':'Đăng nhập'}</button>
<label className="text-sm"><input type="checkbox" name="remember"/> Ghi nhớ email giáo viên để dùng gvcn trên máy riêng</label>
 {localStorage.getItem('9a3.gvcn.alias')&&<button type="button" onClick={()=>{localStorage.removeItem('9a3.gvcn.alias');location.reload()}}>Quên email giáo viên</button>}
 <small>Chỉ sử dụng tài khoản do giáo viên cấp. Phiên đăng nhập kết thúc khi tải lại trang.</small></form></main>
}
function Leader({g,sheet}:{g:number,sheet:any}){
 const [grid,G]=useState(()=>window.innerWidth>=900); const [items,I]=useState<any>(sheet.base),[query,Q]=useState('');
 function edit(id:string,key:string,n:number){
 if(!Number.isInteger(n)||n<0||n>999)return;
 const p=base+'weeklyRecords/'+sheet.week+'/'+id+'/';
 I((prev:any)=>({...prev,[id]:{...prev[id],[key]:n}}));sheet.write({[p+key]:n,[p+'studentId']:id});
 }
 const group=Object.keys(sheet.roster).filter(id=>sheet.roster[id].toLowerCase().includes(query.toLowerCase()));
 return <main className="p-3"><h2 className="font-bold text-xl mb-2">Nhóm {g} • Tuần {sheet.week}</h2>
 <button className={btn+' mb-3'} onClick={()=>G(!grid)}>{grid?'Nhập nhanh + / −':'Xem dạng bảng'}</button>
 <input type="search" className={field+' mb-3'} placeholder="Tìm học sinh trong nhóm" value={query} onChange={e=>Q(e.target.value)}/>
 {grid?<div className="overflow-x-auto"><table className="w-full text-center text-sm"><thead className="bg-slate-100"><tr><th className="sticky left-0 bg-slate-100 min-w-40 text-left p-3">Họ tên học sinh</th><th>Điểm</th>{CRITERIA_LIST.map(c=><th key={c.key} className={'min-w-20 p-2 '+(c.isBonus?'text-emerald-700':'text-rose-700')}>{c.name}<br/>{c.points>0?'+':''}{c.points}</th>)}</tr></thead>
 <tbody>{group.map(id=><tr className="border-t" key={id}><th className="sticky left-0 bg-white text-left p-3">{sheet.roster[id]}</th><td className="bg-blue-50 font-bold p-2">{calculateStudentScore({id} as any,items[id]).finalScore}</td>{CRITERIA_LIST.map(c=><td key={c.key}><input className="w-14 py-2 text-center rounded-md border focus:bg-blue-50" aria-label={sheet.roster[id]+' '+c.name} type="number" min={0} max={999} value={items[id][c.key]} onFocus={e=>e.target.select()} onChange={e=>edit(id,c.key,Number(e.target.value))}/></td>)}</tr>)}</tbody></table></div>:group.map(id=><details key={id} className="mb-2 border rounded-xl"><summary className="p-4 font-semibold text-blue-900 cursor-pointer">{sheet.roster[id]}</summary>
 {CRITERIA_LIST.map(c=>{const v=items[id][c.key];const step='rounded-lg text-xl font-bold bg-blue-100 text-blue-900 w-10 h-10 disabled:opacity-40';return <div key={c.key} className="flex items-center justify-between gap-1 p-2 border-t">
 <span>{c.name}</span><div className="flex gap-1 items-center">
 <button className={step} disabled={v<=0} aria-label={'Giảm '+c.name} onClick={()=>edit(id,c.key,v-1)}>−</button>
 <input className="w-12 h-10 border rounded-lg text-center font-bold" type="text" inputMode="numeric" aria-label={c.name} value={v} onFocus={e=>e.target.select()} onChange={e=>{if(/^\d{0,3}$/.test(e.target.value))edit(id,c.key,Number(e.target.value))}}/>
 <button className={step} disabled={v>=999} aria-label={'Tăng '+c.name} onClick={()=>edit(id,c.key,v+1)}>+</button></div></div>})}</details>)}
 {!group.length&&<p>Không tìm thấy học sinh.</p>}</main>
}
const base='cn_nenep_data/appData/';
const desk='lop9A3/';
const hub=(p:string)=>ref(db,desk+p);
const ids=labels.slice(1).map((_,i)=>i+1);
const officerPath=(week:string,g:number)=>base+'weeklyRemarks/'+week+'/officerRemarks/'+sections[g-7];
function useLive(path:string){
 const [s,S]=useState<any>({});
 React.useEffect(()=>onValue(ref(db,path),x=>S({path,v:x.val()}),()=>S({path,error:true})),[path]);
 return s.path===path?s:{};
}
function useWeek(){
 const cal=useLive(desk+'calendar'),locks=useLive(desk+'locks'),offset=useLive('.info/serverTimeOffset');
 const [time,T]=useState(Date.now);
 React.useEffect(()=>{const id=setInterval(()=>T(Date.now()),5000);return ()=>clearInterval(id)},[]);
 const now=time+(offset.v||0);
 const active=Object.keys(cal.v||{}).find(k=>cal.v[k].from<=now&&now<cal.v[k].until);
 return {cal,locks,active};
}
function ClassLedger({group,week}:any){
 const roster=useLive(desk+'groups/'+group);
 const [rows,R]=useState<any>({}),[err,E]=useState(false);
 React.useEffect(()=>{
 if(!roster.v)return;
 const stops=Object.keys(roster.v).flatMap(id=>CRITERIA_LIST.map(c=>onValue(ref(db,base+'weeklyRecords/'+week+'/'+id+'/'+c.key),snap=>{
 const n=snap.val()??0;
 R((prev:any)=>({...prev,[id]:{...prev[id],[c.key]:n}}))
 },()=>E(true))));
 return ()=>stops.forEach(stop=>stop())
 },[roster.v,week]);
 if(err||roster.error)return <p className="p-4">Chưa đọc được nhóm này. Giáo viên kiểm tra quyền xem 6 nhóm trong Rules.</p>
 if(!roster.v)return <p className="p-4">{roster.path?'Chưa có danh sách.':'Đang tải…'}</p>
 return <div className="overflow-x-auto bg-white rounded-xl border"><table className="text-sm w-full text-center"><thead className="bg-slate-100"><tr>
 <th className="sticky left-0 bg-slate-100 min-w-40 p-3 text-left">Họ tên học sinh</th><th className="p-2">Điểm</th>
 {CRITERIA_LIST.map(c=><th key={c.key} className={'p-2 min-w-20 '+(c.isBonus?'text-emerald-700':'text-rose-700')}>{c.name}<br/>{c.points>0?'+':''}{c.points}</th>)}</tr></thead>
 <tbody>{Object.keys(roster.v).map(id=>{
 const row=rows[id]||{},ok=CRITERIA_LIST.every(c=>row[c.key]!=null);
 return <tr className="border-t" key={id}><th className="sticky left-0 bg-white p-3 text-left">{roster.v[id]}</th>
 <td className="bg-blue-50 text-blue-900 font-bold">{ok?calculateStudentScore({id} as any,row).finalScore:'…'}</td>
 {CRITERIA_LIST.map(c=><td key={c.key} className={!row[c.key]?'text-slate-400':c.isBonus?'text-green-700':'text-red-700'}>{row[c.key]??'…'}</td>)}</tr>})}</tbody></table></div>
}
function Summary6({table}:any){
 return <div className="overflow-x-auto rounded-xl bg-white"><table className="text-center w-full min-w-[530px]"><thead className="bg-blue-900 text-white"><tr>{['Hạng','Nhóm','Sĩ số','Điểm cộng','Điểm trừ','Điểm TB'].map(v=><th className="p-3" key={v}>{v}</th>)}</tr></thead><tbody>{table.map((x:any)=><tr key={x.groupId} className="border-b"><td className="p-4">{x.rank}</td><th>Nhóm {x.groupId}</th><td>{x.memberCount}</td><td className="text-green-700">+{x.totalBonus}</td><td className="text-red-700">−{x.totalPenalty}</td><th>{x.averageScore}</th></tr>)}</tbody></table></div>
}
function StudentWeek({g}:{g:number}){
 const {cal,locks,active}=useWeek();
 const roster=useLive(g<=6?desk+'groups/'+g:desk+'calendar');
 const [chosen,C]=useState(''),[tab,T]=useState(g<=6?'input':'remark');const auto=useAuto();
 const k=chosen||active||'',week=k.slice(1);
 const board=useLive(desk+'board/'+(k||'w0'));
 const status=useLive(desk+'status/'+(k||'w0')+'/'+g);
 const locked=k!==active||!!locks.v?.[k]||!locks.path||locks.error;
 const msg=[cal,locks,roster].some(x=>x.error)?'Chưa có quyền. Kiểm tra Rules và tài khoản.':
 ![cal,locks,roster].every(x=>x.path)?'Đang tải…':!cal.v?'Giáo viên cần đồng bộ lịch lần đầu.':!k?'Ngoài lịch học. Chọn tuần để xem thi đua.':'';
 const table:any[]=Object.values(board.v?.rows||{}).sort((a:any,b:any)=>a.rank-b.rank);
 const [view,V]=useState(g);
 const tabs:any[]=[['home','Trang chủ thi đua 6 nhóm',Trophy],['input','Sổ nề nếp tuần',TableProperties],['morning','15p đầu giờ',Clock],['afternoon','Học trái buổi',SunMoon],['reports','Thống kê & Báo cáo',BarChart3]];
 if(g>6)tabs.push(['remark','Nhận xét tuần',MessageSquare]);
 const rows=board.v?.[tab]||[];
 const mine=g<=6?view===g:tab==='remark';
 return <div className="min-h-screen bg-slate-100 text-slate-900">
 <header className="text-white text-sm shadow-md">
 <div className="bg-slate-950 px-5 py-2 flex items-center gap-3"><b className="text-emerald-300">● Lớp 9A3 · THCS</b><span className="ml-auto">{labels[g]}</span><button className="text-rose-300 font-bold" onClick={()=>{if(auto.leave())void logout()}}>Đăng xuất</button></div>
 <div className="bg-blue-900 px-5 py-2 flex flex-wrap items-center gap-3"><Calendar size={16}/> Tuần
 <select aria-label="Tuần" className="text-slate-900 bg-white rounded-lg p-1" value={chosen} onChange={e=>{if(auto.leave())C(e.target.value)}}><option value="">Theo lịch {active?'• Tuần '+active.slice(1):''}</option>
 {Object.keys(cal.v||{}).sort((a,b)=>+a.slice(1)- +b.slice(1)).map(x=><option key={x} value={x}>Tuần {x.slice(1)} • HK {cal.v[x].term}</option>)}</select>
 <span>{cal.v?.[k]?.label}</span><b className="ml-auto text-amber-200">2026 – 2027 • HK {cal.v?.[k]?.term||'–'}</b></div>
 <div className="bg-blue-600 flex items-center flex-wrap px-5 py-4 gap-3"><div className="bg-red-600 rounded-xl ring-2 ring-amber-300 p-2"><GraduationCap size={26}/></div><div><h1 className="text-xl font-bold">QUẢN LÝ NỀ NẾP LỚP 9A3</h1><p>Trường TH và THCS Phước Hưng</p></div>
 <button className="ml-auto bg-white text-blue-800 font-bold rounded-lg px-4 py-2" onClick={()=>T('home')}>Trang chủ</button></div>
 <nav className="flex gap-2 flex-wrap bg-blue-800 p-2 px-4">{tabs.map(([v,title,Icon])=><button key={v} onClick={()=>T(v)} className={'flex items-center gap-2 font-semibold rounded-lg px-3 py-2 '+(tab===v?'bg-white text-blue-800':'hover:bg-blue-700')}><Icon size={16}/>{title}</button>)}</nav></header>
 <section className="max-w-screen-2xl mx-auto p-3 md:p-5">
 <div className="rounded-xl bg-white p-3 mb-3 font-semibold">{msg||('Tuần '+week+' • '+labels[g]+' • '+(locked||!mine||!['input','remark'].includes(tab)?'Chỉ xem':'Được chỉnh sửa'))}</div>
 {auto.busy()||(!msg&&!locked&&mine&&['input','remark'].includes(tab))?auto.bar:null}
 {!msg&&<><div hidden={tab!=='home'}>
 <h2 className="text-xl font-bold mb-3">Bảng thi đua tuần {week}</h2>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{table.map(x=><article key={x.groupId} className="bg-white rounded-2xl p-5 border border-blue-100">
 <b className="float-right text-blue-700">Hạng {x.rank}</b><h3 className="font-bold text-lg">Nhóm {x.groupId}</h3>
 <p className="text-blue-800 text-3xl my-3 font-bold">{x.averageScore} <small className="text-sm">điểm TB</small></p>
 <span>{x.memberCount} thành viên • +{x.totalBonus} / −{x.totalPenalty} điểm</span></article>)}</div>
 <p className="my-4">{table.length?'Bảng tổng hợp đồng bộ khi sổ giáo viên mở.':'Chưa có bảng tổng hợp tuần này.'}</p>
 <button className={btn} onClick={()=>{T(g<=6?'input':'remark');V(g)}}>{locked?'Xem':'Nhập'} • {labels[g]}</button></div>
 {tab==='input'&&g<=6&&<><div className="flex flex-wrap gap-2 mb-3">{[1,2,3,4,5,6].map(i=><button className={view===i?btn:'bg-white text-blue-900 border rounded-lg px-3 py-2'} key={i} onClick={()=>V(i)}>Nhóm {i}{i===g?' · Của tôi':''}</button>)}</div>
 {(!mine||locked)&&<ClassLedger key={k+':'+view} week={week} group={view}/>}</>}
 {((tab==='input'&&g>6)||tab==='reports')&&<><h2 className="font-bold text-lg mb-3">Tổng hợp thi đua tuần {week}</h2><Summary6 table={table}/><p className="mt-3">Bảng tổng hợp cập nhật khi sổ giáo viên đồng bộ.</p></>}
 {['morning','afternoon'].includes(tab)&&<section className="rounded-xl bg-white p-4"><h2 className="text-lg font-bold mb-3">{tab==='morning'?'15 phút đầu giờ':'Học trái buổi'} • Tuần {week}</h2>
 {rows.length?rows.map((x:any)=><div key={x.date+x.group} className="flex justify-between gap-3 py-3 border-t"><span>{x.date}</span><b>Nhóm {x.group}</b><span>{x.count} lượt ghi nhận</span></div>):<p>Chưa có ghi nhận được đồng bộ trong tuần này.</p>}</section>}
 <div hidden={g<=6?tab!=='input'||!mine||locked:tab!=='remark'}>{k?<Editor key={k+JSON.stringify(roster.v)} g={g} push={auto.push} week={week} roster={roster.v} locked={locked}/>:null}</div></>}
 </section></div>
}
function Editor({g,week,roster,locked,push}:any){
 const [sheet,S]=useState<any>(null),[error,E]=useState(false);
 React.useEffect(()=>{
 const write=(patch:Patch)=>push({...patch,[desk+'status/w'+week+'/'+g]:serverTimestamp()});
 let alive=true;
 (async()=>{
 if(g>6){
 const x=(await get(ref(db,officerPath(week,g)))).val()||{};
 if(alive)S({week,write,entry:{body:x.generalSummary||x.content||'',rating:x.rating||''}});
 }else{
 if(!roster)throw Error();
 const items:any={};
 await Promise.all(Object.keys(roster).map(async id=>{
 items[id]={};
 await Promise.all(CRITERIA_LIST.map(async c=>{items[id][c.key]=(await get(ref(db,base+'weeklyRecords/'+week+'/'+id+'/'+c.key))).val()??0}));
 }));
 if(alive)S({week,write,base:items,roster});
 }
 })().catch(()=>{if(alive)E(true)});
 return ()=>{alive=false}
 },[week,g]);
 return error?<p>Không tải được sổ. Kiểm tra kết nối, danh sách nhóm và quyền Firebase.</p>:!sheet?<p>Đang tải sổ…</p>:<fieldset className="bg-white rounded-xl" disabled={locked}>{g<=6?<Leader g={g} sheet={sheet}/>:<Officer g={g} sheet={sheet}/>}</fieldset>
}
function shared(data:AppState){
 const calendar:any={},groups:any={},board:any={};
 for(const w of data.weeks.filter(Boolean)){
 const from=Date.parse(w.startDate+'T00:00:00+07:00'),until=Date.parse(w.endDate+'T00:00:00+07:00')+86400000;
 if(!(from<until))throw Error('Lịch tuần '+w.id+' có ngày không hợp lệ.');
 const overlap=Object.keys(calendar).find(k=>from<calendar[k].until&&until>calendar[k].from);
 if(overlap)throw Error('Lịch tuần '+w.id+' trùng tuần '+overlap.slice(1)+'. Kiểm tra lại ngày.');
 calendar['w'+w.id]={from,until,term:w.semester??(w.id>=19?2:1),label:w.startDate+' → '+w.endDate};
 const totals=(list:any[])=>{
 const counts:any={};
 for(const r of Object.values(list||{})){
 if(!r||r.weekId!==w.id||!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))||![1,2,3,4,5,6].includes(r.groupId))continue;
 const item=counts[r.date+'-'+r.groupId]??={date:r.date,group:r.groupId,count:0};item.count++;
 }
 return Object.values(counts);
 };
 board['w'+w.id]={morning:totals(data.morningDutyRecords),afternoon:totals(data.afternoonRecords),rows:calculateGroupSummaries(data.students,data.weeklyRecords[w.id]||{}).map(({rank,groupId,memberCount,averageScore,totalPenalty,totalBonus})=>({rank,groupId,memberCount,averageScore,totalPenalty,totalBonus}))};
 }
 for(const s of data.students)if(s.groupId>=1&&s.groupId<=6)(groups[s.groupId]??={})[s.id]=s.name;
 return {calendar,groups,board};
}
export function explainSync(e:any){
 const text=String(e?.message||'');
 if(text.startsWith('Lịch tuần ')||text.startsWith('Sổ ')||text.startsWith('Có dữ liệu'))return text;
 if(/permission|denied/i.test(text+' '+e?.code))return 'Firebase từ chối quyền. Kiểm tra Rules và UID giáo viên.';
 if(!navigator.onLine||/disconnect|network/i.test(text))return 'Mất kết nối. Giữ trang này và kiểm tra mạng.';
 return 'Kiểm tra dữ liệu lớp và kết nối Firebase. '+(e?.code||'');
}
export async function syncBoard(){
 const raw=(await get(root)).val();
 if(!raw?.appData||!auth.currentUser)throw Error('Sổ chưa có dữ liệu hoặc phiên đã kết thúc.');
 const summary=shared(setup(raw.appData));
 await update(hub(''),summary);
}
export function TeacherBar({data,dirty,busy,save,exit,sync,notice}:any){
 const {locks,active}=useWeek(),k='w'+data.currentWeekId,locked=!!locks.v?.[k];
 const status=useLive(desk+'status/'+k);
 const connected=useLive('.info/connected');
 function backup(){
 const url=URL.createObjectURL(new Blob([JSON.stringify(sanitize(data))],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='So_9A3_tuan_'+data.currentWeekId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 return <div className="flex flex-wrap items-center gap-2 bg-slate-900 text-white text-sm p-3">
 <b>{dirty?'Có thay đổi chưa lưu':'Sổ giáo viên • Không có thay đổi cần lưu'}</b>
 {dirty&&<button disabled={busy} className={btn} onClick={save}>Lưu Firebase</button>}
 <button disabled={busy} className={btn} onClick={sync}>Đồng bộ lịch và bảng lớp</button>
 <button className="underline" onClick={backup}>Tải bản sao sổ</button>
 <span role="status">{connected.v===false?'Đang chờ kết nối Firebase…':notice}</span>
 <span>{(active?'Học sinh nhập tuần '+active.slice(1):'Chưa có tuần đang học')}</span>
 <button disabled={!locks.path||locks.error} className={btn} onClick={()=>set(hub('locks/'+k),locked?null:true).catch(()=>alert('Kiểm tra quyền Firebase'))}>{locked?'Mở lại':'Khóa'} tuần {data.currentWeekId}</button>
 <button className="ml-auto underline" onClick={exit}>Đăng xuất</button>
 <details className="w-full"><summary className="cursor-pointer">Tuần {data.currentWeekId} • {status.path&&!status.error?ids.filter(g=>status.v?.[g]).length:'–'}/10 đã nhập dữ liệu</summary>
 <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">{ids.map(g=><span key={g}>{labels[g]} • {status.v?.[g]?'Đã lưu':'Chưa lưu'}</span>)}</div></details></div>
}
const canonical=(v:any):any=>v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!=null).map(k=>[k,canonical(v[k])])):v;
const same=(a:any,b:any)=>a===b||JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function reconcile(old:any,local:any,remote:any):any{
 if(same(old,remote)||same(local,remote))return local;
 if(same(old,local))return remote;
 if([local,remote].every(v=>v&&typeof v==='object')&&(!old||typeof old==='object')){
 const next:any=Array.isArray(local)?[...local]:{...local};
 for(const key of new Set([...Object.keys(old||{}),...Object.keys(local),...Object.keys(remote)])){
 const v=reconcile(old?.[key],local[key],remote[key]);
 if(v===undefined)delete next[key];else next[key]=v
 }
 return next;
 }
 throw Error('conflict')
}
export function useDirect(data:any,saved:any,change:any,mark:any,busy:boolean,version:number){
 const live=useLive('cn_nenep_data');
 const [err,E]=useState('');
 React.useEffect(()=>{
 if(busy||!live.v?.appData)return;
 if((live.v.updatedAt??0)!==version){E('Sổ đã thay đổi trên máy giáo viên khác. Sao chép phần đang sửa rồi tải lại.');return}
 try{
 const snap=setup(live.v.appData),a:any={},b:any={};
 for(const key of ['weeklyRecords','weeklyRemarks'] as const){
 if(!same(saved[key],snap[key])){
 a[key]=reconcile(saved[key],data[key],snap[key]);b[key]=snap[key];
 }}
 if(Object.keys(b).length){change({...data,...a});mark({...saved,...b})}
 E('')
 }catch{E('Hai người sửa cùng một ô. Sao chép phần đang sửa rồi tải lại để kiểm tra.')}
 },[live.v,data,saved,busy,version]);
 return live.error?'Mất kết nối sổ lớp. Kiểm tra quyền Firebase.':err
}

function ReviewDemo(){
 const [week,W]=useState(15), [mode,M]=useState('Tất cả');
 const modes=['Tất cả','Đi trễ','Nghỉ không phép','Cảnh báo','Tiến bộ'];
 const sample=(i:number,w:number)=>({id:'HS'+String(i+1).padStart(2,'0'),group:1+i%6,
 late:i===0?w-12:i===1?Math.max(0,14-w):(i+w)%11===0?1:0,
 absent:(i+w)%13===0?1:0,good:(i*3+w)%5});
 const rows=Array.from({length:18},(_,i)=>{
 const r=sample(i,week),prior=sample(i,week-1);
 const alert=r.absent>0||r.late>=2,up=!alert&&r.late+r.absent<prior.late+prior.absent;
 return {...r,alert,up,note:alert?'Cần xác minh':up?'Tiến bộ':'Theo dõi'};
 });
 const shown=rows.filter(r=>mode===modes[0]||mode===modes[1]&&r.late>0||mode===modes[2]&&r.absent>0||mode===modes[3]&&r.alert||mode===modes[4]&&r.up);
 function download(){
 const csv=['Mã;Nhóm;Đi trễ;Nghỉ không phép;Điểm tốt;Nhận xét',...shown.map(r=>[r.id,r.group,r.late,r.absent,r.good,r.note].join(';'))];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='Du_lieu_mau_Tuan_'+week+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 return <main className="min-h-screen bg-slate-100 text-slate-800 p-4"><div className="max-w-5xl mx-auto space-y-4">
 <header className="bg-blue-900 text-white p-5 rounded-2xl"><button className="float-right underline" onClick={logout}>Đăng xuất</button><b>THẨM ĐỊNH • DỮ LIỆU GIẢ LẬP</b><h1 className="text-2xl font-bold mt-3">Theo dõi nề nếp lớp mẫu</h1><p>Phiên bản minh họa riêng • Không kết nối sổ lớp thật</p></header>
 <div className="flex flex-wrap gap-3 items-center"><label>Tuần <select className={field} value={week} onChange={e=>W(Number(e.target.value))}>{[13,14,15].map(w=><option key={w}>{w}</option>)}</select></label><button className={btn} onClick={download}>Xuất bảng mẫu CSV</button></div>
 <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Lượt đi trễ',rows.reduce((a,r)=>a+r.late,0)],['Nghỉ không phép',rows.reduce((a,r)=>a+r.absent,0)],['Cần xác minh',rows.filter(r=>r.alert).length],['Tiến bộ',rows.filter(r=>r.up).length]].map(([k,v])=><div key={k} className="rounded-xl bg-white p-4">{k}<div className="text-2xl font-bold text-blue-800">{v}</div></div>)}</div>
 <section className="bg-white rounded-xl p-4"><b>Số lượt đi trễ theo tuần</b>{[13,14,15].map(w=>{const n=rows.reduce((a,_,i)=>a+sample(i,w).late,0);return <div key={w} className="flex items-center gap-3 my-2">Tuần {w}<div style={{height:12,width:n*8+'%',background:w===week?'#0f766e':'#94a3b8',borderRadius:6}}/>{n}</div>})}</section>
 <nav className="flex flex-wrap gap-2">{modes.map(m=><button key={m} className={mode===m?btn:'rounded-lg bg-white px-3 py-2'} onClick={()=>M(m)}>{m}</button>)}</nav>
 <p className="text-sm">Quy tắc minh họa cho {shown.length} kết quả đang hiển thị. Cần xác minh khi nghỉ không phép hoặc đi trễ từ hai lượt. Tiến bộ khi tổng hai loại giảm so với tuần trước và không còn cảnh báo.</p>
 <div className="overflow-auto rounded-xl bg-white"><table className="w-full text-center"><thead className="bg-slate-200"><tr>{['Mã mẫu','Nhóm','Đi trễ','Nghỉ không phép','Điểm tốt','Nhận xét'].map(t=><th key={t} className="p-3">{t}</th>)}</tr></thead><tbody>{shown.map(r=><tr key={r.id} className="border-b border-slate-200"><td className="p-2">{r.id}</td><td>{r.group}</td><td>{r.late}</td><td>{r.absent}</td><td>{r.good}</td><td style={{color:r.alert?'#b91c1c':r.up?'#047857':'#475569'}}>{r.note}</td></tr>)}</tbody></table></div>
 </div></main>
}
