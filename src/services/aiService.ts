import type {CalculatedStudentScore as Score, GroupSummary as Group, Student} from '../types/discipline';
import type {StudentViolationsSummary,AIMessageTone} from '../types/ai';
function summarize(groups:Group[]=[]){
 return groups.filter(g=>g.memberCount>0).map(g=>{
 const total=(k:keyof Score['record'])=>g.students.reduce((a,s)=>a+Number(s.record?.[k]||0),0);
 const late=total('diTre'), absent=total('nghiKP'),talk=total('matTratTu');
 const advice=[absent?'xác minh riêng các buổi nghỉ chưa phép':'',late?'nhắc giờ đến lớp':'',talk?'thống nhất cách giữ trật tự khi chuyển hoạt động':''].filter(Boolean);
 return 'Nhóm '+g.groupId+' ('+g.memberCount+' em) • Điểm trung bình '+g.averageScore.toFixed(2)+'. Ghi nhận '+total('phatBieu')+' lượt phát biểu, '+total('diemTot')+' điểm tốt. Đi trễ '+late+', nghỉ không phép '+absent+', mất trật tự '+talk+' lượt. Tuần tới, '+(advice.join(', ')||'khuyến khích từng em tham gia xây dựng bài')+'.';
 }).join('\n\n')||'Chưa có nhóm có học sinh để tổng hợp.';
}
export async function generateWeeklyComment(p:{groupSummaries?:Group[],weekName?:string,[key:string]:unknown}){
 return {comment:(p.weekName||'Tuần đang chọn')+' • Dự thảo theo số liệu hiện có. Kiểm tra tiến độ nhập sổ trước khi dùng.\n'+summarize(p.groupSummaries)};
}
export async function sendChatMessage(p:{message:string,history:unknown[],context:{currentWeekScores:Score[],groupSummaries:Group[],currentWeek:{name:string},[k:string]:unknown}}){
 const q=p.message.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
 const ctx=p.context, gs=ctx.groupSummaries.filter(g=>g.memberCount);
 const respond=(v:string)=>({reply:ctx.currentWeek.name+' • Theo sổ tuần hiện có\n'+v});
 if(/tuan truoc|tuan sau|tuan \\d|trai buoi|tien bo/.test(q))return respond('Chỉ hỗ trợ số liệu chính khóa của tuần đang chọn.');
 if(/nhan xet/.test(q))return respond(summarize(gs));
 if(/dan dau|dung dau|hang 1/.test(q))return respond(gs.filter(g=>g.rank===1).map(g=>'Nhóm '+g.groupId+' • '+g.averageScore.toFixed(2)+' điểm').join(', ')||'Chưa có xếp hạng.');
 const fields:Record<string,string[]>={'nghi khong phep':['nghiKP'],'nghi co phep':['nghiCP'],'di tre':['diTre'],'di muon':['diTre'],'nghi hoc':['nghiKP','nghiCP'],'vang':['nghiKP','nghiCP'],'bo tiet':['boTiet'],'mat trat tu':['matTratTu'],'phat bieu':['phatBieu'],'diem tot':['diemTot']};
 const key=Object.keys(fields).find(k=>q.includes(k));
 if(!key)return respond('Chọn câu hỏi gợi ý hoặc nhập một nội dung như “đi trễ”, “vắng học”, “bỏ tiết”.');
 const list=ctx.currentWeekScores.map(s=>({name:s.student.name,n:fields[key].reduce((a,k)=>a+Number((s.record as any)?.[k]||0),0)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 return respond(list.length?list.length+' học sinh, '+list.reduce((a,x)=>a+x.n,0)+' lượt.\n'+list.map(x=>x.name+' • '+x.n+' lượt').join('\n'):'Chưa thấy lượt tương ứng. Hãy kiểm tra các nhóm đã nhập đủ chưa.');
}
export async function fetchParentMessage(p:{student:Student,weekName:string,violationsSummary:StudentViolationsSummary,tone:AIMessageTone,[k:string]:unknown}){
 const v=p.violationsSummary;
 const details='Theo sổ '+p.weekName+', em '+p.student.name+' có '+v.diTre+' lượt đi trễ, '+v.nghiCP+' lượt nghỉ có phép và '+v.nghiKP+' lượt nghỉ không phép.';
 const text='Kính chào quý phụ huynh. '+details+(p.tone==='concise_zalo'?'':' Sổ ghi nhận '+v.phatBieu+' lượt phát biểu và '+v.diemTot+' điểm tốt.')+' Mong gia đình cùng kiểm tra thông tin và cho tôi biết nếu em cần hỗ trợ. Xin cảm ơn.';
 return {zaloMessage:text,emailSubject:'Trao đổi với gia đình • '+p.weekName,emailBody:text};
}
