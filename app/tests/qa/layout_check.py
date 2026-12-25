"""HUD/touch button overlap & drawer/joystick containment at 4 phone sizes: python tests/qa/layout_check.py"""
import os, pathlib
from playwright.sync_api import sync_playwright
URL = pathlib.Path(__file__).resolve().parents[2].joinpath('index.html').as_uri() + '?canvas'
CH = os.environ.get('CHROME_PATH', '/opt/pw-browsers/chromium-current/chrome-linux64/chrome')
OV = """(extraSel)=>{MPG.UI.refreshSquad=()=>{};['#tWhis','#tThr'].forEach(q=>document.querySelector(q).classList.remove('hidden'));const d=document.querySelector('#spDock');d&&d.classList.remove('empty');
 const els=[...document.querySelectorAll('#touch button, #rightDock > div > button, #hpBox, #hud .card, #hud button' + (extraSel ? ', ' + extraSel : ''))].filter(e=>getComputedStyle(e).display!=='none'&&parseFloat(getComputedStyle(e).opacity)>0.05&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().width>0&&(extraSel || !e.closest('#hubPop,#toolbar')));
 const r=els.map(e=>{const b=e.getBoundingClientRect();return [e.id||e.className.slice(0,14),b.left,b.top,b.right,b.bottom]});const ov=[];
 for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const a=r[i],c=r[j];if(a[0]===c[0])continue;if(!(a[3]<=c[1]+0.5||c[3]<=a[1]+0.5||a[4]<=c[2]+0.5||c[4]<=a[2]+0.5))ov.push(a[0]+' x '+c[0])}
 return {ov,off:r.filter(a=>a[1]<-1||a[2]<-1||a[3]>innerWidth+1||a[4]>innerHeight+1).map(a=>a[0])}}"""
ok = 0; n = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH) if os.path.exists(CH) else p.chromium.launch()
    for (w, h) in [(390, 844), (844, 390), (667, 375), (375, 667)]:
        pg = b.new_page(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until='domcontentloaded', timeout=120000); pg.wait_for_timeout(4000)
        pg.evaluate("()=>document.querySelector('#tNew').click()"); pg.wait_for_timeout(300); pg.evaluate("()=>document.querySelector('#tStart').click()"); pg.wait_for_timeout(4000)
        pg.evaluate("()=>{const r=document.getElementById('rotate41');r&&r.remove()}")
        r = pg.evaluate(OV, None)
        hub = pg.evaluate("()=>{document.querySelector('#hHub').click();return [...document.querySelectorAll('#hubPop .hub-grid > button')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.id)}")
        r_hub = pg.evaluate(OV, '#hubPop')
        pg.evaluate("()=>document.querySelector('#tToolsToggle').click()"); pg.wait_for_timeout(150)
        r_tb = pg.evaluate(OV, '#toolbar')
        pg.evaluate("()=>document.querySelector('#tToolsToggle').click()"); pg.wait_for_timeout(100)
        joy_ok = pg.evaluate("""()=>{
          const base=document.querySelector('#joyBase'), knob=document.querySelector('#joyKnob');
          const br=base.getBoundingClientRect(), cx=br.left+br.width/2, cy=br.top+br.height/2;
          base.dispatchEvent(new PointerEvent('pointerdown',{pointerId:9,clientX:cx,clientY:cy,bubbles:true}));
          base.dispatchEvent(new PointerEvent('pointermove',{pointerId:9,clientX:cx+120,clientY:cy,bubbles:true}));
          const kr=knob.getBoundingClientRect(), br2=base.getBoundingClientRect();
          const dist=Math.hypot((kr.left+kr.width/2)-(br2.left+br2.width/2),(kr.top+kr.height/2)-(br2.top+br2.height/2));
          const maxAllowed=(br2.width-kr.width)/2 + 1;
          base.dispatchEvent(new PointerEvent('pointerup',{pointerId:9,bubbles:true}));
          return dist <= maxAllowed;
        }""")
        good = not r['ov'] and not r['off'] and not r_hub['ov'] and not r_hub['off'] and not r_tb['ov'] and not r_tb['off'] and joy_ok and hub == ['hBag', 'hFarm', 'hBook', 'hMenu'] and not errs
        n += 1; ok += good; print(('  ok  ' if good else '  FAIL'), f'{w}x{h}', '' if good else (r, r_hub, r_tb, joy_ok, hub, errs[:2]), flush=True)
        pg.screenshot(path=str(pathlib.Path(__file__).with_name('shots') / f'layout_{w}x{h}.png')); pg.close()
    b.close()
print(f"\n{ok}/{n} passed")
assert ok == n
