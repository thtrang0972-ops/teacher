// Có thể điền khóa công khai Firebase Web giữa hai dấu nháy trước khi build.
export const configuredKey:string = '';
export const webKey = configuredKey || localStorage.getItem('9a3.webConfig.v1') || '';
