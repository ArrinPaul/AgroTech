import {chromium} from 'playwright';
const d='C:/Users/Arrin Paul/AppData/Local/Temp/claude/s/409144190906/scratchpad/demo/';
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(()=>localStorage.setItem('agrotech-theme','dark'));
const p=await c.newPage();
await p.goto('http://localhost:5190/demo/index.html?path=/items');await p.waitForTimeout(1500);await p.screenshot({path:d+'m-items.png'});
await p.click('button[aria-label*="menu" i]').catch(()=>{});await p.waitForTimeout(500);await p.screenshot({path:d+'m-menu.png'});
await b.close();
