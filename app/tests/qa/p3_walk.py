import os
import pathlib
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parents[2]/'index.html').as_uri()+'?canvas'
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}))
    pg=b.new_page(viewport={'width':900,'height':500}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(2500); pg.click('#tNew'); pg.click('#tStart'); pg.wait_for_timeout(3000)
    # render a contact sheet of frames straight from SpriteCanvases
    data=pg.evaluate("""()=>{const keys=['p_f','p_m','p_vet','p_phosop','p_teller'];const c=document.createElement('canvas');c.width=12*76;c.height=keys.length*100;const g=c.getContext('2d');g.fillStyle='#9fd18a';g.fillRect(0,0,c.width,c.height);
      keys.forEach((k,r)=>{for(let d=0;d<3;d++)for(let f=0;f<4;f++){const cv=MPG.SpriteCanvases[`${k}_${d}_${f}`];if(cv)g.drawImage(cv,(d*4+f)*76,r*100);}});
      const h=['native','leghorn','rir','silkie','golden'];h.forEach((b,i)=>{for(const [j,s] of [['_0',0],['_1',1],['_peck',2]].entries()){const cv=MPG.SpriteCanvases['hen_'+b+s[0]];}});
      return c.toDataURL()}""")
    import base64; open(str(pathlib.Path(__file__).with_name('shots')/'sheet.png'),'wb').write(base64.b64decode(data.split(',')[1]))
    print(errs); b.close()
