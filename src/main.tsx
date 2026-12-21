import {createRoot} from 'react-dom/client';
import './index.css';
import {webKey,configuredKey} from './webKey';
const root=createRoot(document.getElementById('root')!);
function setup(){
 root.render(<main className="p-6 max-w-xl mx-auto"><h1 className="font-bold text-xl">Lớp 9A3 • Kết nối Firebase</h1>
 <p className="my-4">Dán cấu hình firebaseConfig của ứng dụng web trang-ec9ce. Chỉ khóa Firebase Web được lưu trên trình duyệt này. Không nhập mật khẩu hoặc khóa Gemini.</p>
 <form onSubmit={e=>{e.preventDefault();const raw=String(new FormData(e.currentTarget).get('config')).trim();
 const key=raw.match(/AIza[\w-]{35}(?![\w-])/)?.[0];
 if(!key||raw.includes('PRIVATE KEY')||(raw.includes('projectId')&&!raw.includes('trang-ec9ce')))return alert('Kiểm tra lại cấu hình Firebase Web của trang-ec9ce.');
 localStorage.setItem('9a3.webConfig.v1',key);location.reload()}}>
 <textarea required className="w-full border rounded-xl p-3" name="config" rows={6} placeholder="Dán firebaseConfig tại đây"/>
 <button className="bg-blue-700 text-white p-3 rounded-xl mt-3">Lưu và mở đăng nhập</button></form></main>);
}
if(!webKey)setup();else import('./secure').then(({Gate})=>root.render(<Gate/>)).catch(()=>setup());
