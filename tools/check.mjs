import {readFileSync} from 'fs'; import {balance,merged} from '../calc.mjs';
const d=JSON.parse(readFileSync(process.argv[2]));const days=merged(d);
console.log('2025 end',balance(d,days,'2025-12-31'),'(Excel 17)','2026 end',balance(d,days),'(Excel 21.85)');
