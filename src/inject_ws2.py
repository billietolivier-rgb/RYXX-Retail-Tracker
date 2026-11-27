"""Voegt de whitespot-module (src/whitespots.*) toe aan een gebouwde Expansietracker-HTML (artifact of app). Idempotent."""
import sys,re,os
D=os.path.dirname(os.path.abspath(__file__))
css=open(os.path.join(D,'whitespots.css'),encoding='utf-8').read()
html=open(os.path.join(D,'whitespots.html'),encoding='utf-8').read()
js=open(os.path.join(D,'whitespots.js'),encoding='utf-8').read()
def inject(s):
    # 1. CSS
    s=re.sub(r'/\*WS2CSS\*/.*?/\*/WS2CSS\*/','',s,flags=re.S)
    i=s.find('</style>'); s=s[:i]+'/*WS2CSS*/\n'+css+'/*/WS2CSS*/\n'+s[i:]
    # 2. HTML in de tab White spots
    s=re.sub(r'<!--WS2-->.*?<!--/WS2-->','',s,flags=re.S)
    s=s.replace('<details class="fold" id="wsOld"><summary><h2>Eenvoudige analyse per gemeente (vorige versie)</h2></summary>','').replace('</details><!--/wsOld-->','')
    a=s.find('<section class="tab" id="t-ws">'); assert a>0
    a2=a+len('<section class="tab" id="t-ws">'); b=s.find('</section>',a2)
    old=s[a2:b]
    s=s[:a2]+'\n<!--WS2-->'+html+'<!--/WS2-->\n<details class="fold" id="wsOld"><summary><h2>Eenvoudige analyse per gemeente (vorige versie)</h2></summary>'+old+'</details><!--/wsOld-->\n'+s[b:]
    # 3. kaart: cirkels met straal in km en zichtbaarheid per zoomniveau
    A="else c=el2('circle',{cx:x,cy:y,r:o.radius||5,"
    B="else c=el2('circle',{cx:x,cy:y,r:o.km?Math.max(1.5,Math.abs(proj(it.lat,it.lon+o.km/(111.32*Math.cos(it.lat*Math.PI/180)))[0]-x)):(o.radius||5),"
    if B not in s: assert A in s; s=s.replace(A,B,1)
    A2="const o=it.o||{};\n      let c;"
    B2="const o=it.o||{}; if(o.minZoom&&view.zoom<o.minZoom) continue;\n      let c;"
    if B2 not in s: assert A2 in s; s=s.replace(A2,B2,1)
    A3="if(x<-30||y<-30||x>W()+30||y>H()+30) continue;"
    B3="if(!it.o?.km&&(x<-30||y<-30||x>W()+30||y>H()+30)) continue; if(it.o?.km&&(x<-400||y<-400||x>W()+400||y>H()+400)) continue;"
    if B3 not in s: assert A3 in s; s=s.replace(A3,B3,1)
    # 4. script na het hoofdscript
    s=re.sub(r'<script id="ws2js">.*?</script>\n?','',s,flags=re.S)
    m=s.find('const D = JSON.parse(document.getElementById(\'data\')'); e=s.find('</script>',m)+len('</script>')
    s=s[:e]+'\n<script id="ws2js">\n'+js+'\n</script>\n'+s[e:]
    return s
for p in sys.argv[1:]:
    s=open(p,encoding='utf-8').read(); n=len(s); s=inject(s); open(p,'w',encoding='utf-8').write(s); print(p,n,'->',len(s))
