import {chromium} from 'playwright';
const d='C:/Users/Arrin Paul/AppData/Local/Temp/claude/s/409144190906/scratchpad/demo/';
const b=await chromium.launch();
for(const t of ['light','dark']){const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(x=>localStorage.setItem('agrotech-theme',x),t);
const p=await c.newPage();
await p.goto('http://localhost:5190/demo/index.html?path=/');await p.waitForTimeout(1500);
await p.getByRole('button',{name:/open navigation menu/i}).click();await p.waitForTimeout(500);
await p.screenshot({path:`${d}m-menu-${t}.png`});
await p.keyboard.press('Escape');}
await b.close();
