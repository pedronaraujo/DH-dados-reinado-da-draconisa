// Efeitos dos conjuntos (GLSL), versão 2.
//
// Tudo é calculado no espaço do objeto, com o dado normalizado para raio ~1, e
// em cor linear. Entradas de cada efeito:
//   P  ponto na superfície      D  direção do olhar (câmera → ponto)
//   N  normal da superfície     C  câmera      U  "para cima" da tela
//   W  "para cima" do mundo
// Os planos das faces (uDrcPl) vêm da geometria real do dado: o raio refrata na
// entrada, atravessa o dado e encontra as faces de trás, como numa gema.

export const GLSL = {
/* ------------------------------------------------------------------ base -- */
lib: /* glsl */`
float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat3 ROT=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm2(vec3 p){return n(p)*.66+n(ROT*p*2.03+3.1)*.34;}
float fbm3(vec3 p){float a=n(p)*.56;p=ROT*p*2.02+3.1;a+=n(p)*.29;p=ROT*p*2.03+1.7;return a+n(p)*.15;}
float sat(float x){return clamp(x,0.,1.);}
float ease2(float x){x=sat(x);return x*x*(3.-2.*x);}
vec3 rainbow(float x){return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67)));}

// Estúdio de luz (direção no mundo): janela difusa, faixa lateral e céu suave.
float lamp(vec3 d,vec3 L,vec2 sz,float soft){vec3 X=normalize(cross(vec3(.02,1.,.05),L)),Y=cross(L,X);float c=dot(d,L);if(c<.05)return 0.;
vec2 q=abs(vec2(dot(d,X),dot(d,Y))/c)-sz;return smoothstep(soft,-soft,max(q.x,q.y));}
vec3 env(vec3 d){
vec3 c=mix(vec3(.006,.007,.010),vec3(.045,.052,.070),smoothstep(-.5,1.,d.y));
vec3 L=normalize(vec3(-.62,.66,-.5));float w=lamp(d,L,vec2(.34,.26),.035);
c+=vec3(3.6,3.7,3.9)*w;
c+=vec3(1.5,1.25,1.)*lamp(d,normalize(vec3(.86,.42,.3)),vec2(.1,.62),.06);
c+=vec3(.5,.62,.9)*lamp(d,normalize(vec3(.1,.3,.95)),vec2(.8,.1),.09);
return c;}
float gloss=1.;
vec3 envO(vec3 d){return env(normalize(drcM*d))*gloss;}
float fres(vec3 D,vec3 N){float c=1.-sat(-dot(D,N));float c2=c*c;return .045+.955*c2*c2*c;}

// Raio dentro do poliedro (planos escalados por s): entrada, saída e normais.
bool slab(vec3 o,vec3 d,float s,out float t0,out float t1,out vec3 n0,out vec3 n1){t0=-9.;t1=9.;n0=-d;n1=d;
if(uDrcNp<3.5){float b=dot(o,d),c=dot(o,o)-.81*s*s,q=b*b-c;if(q<0.)return false;q=sqrt(q);t0=-b-q;t1=-b+q;n0=normalize(o+d*t0);n1=normalize(o+d*t1);return true;}
for(int i=0;i<20;i++){if(float(i)>=uDrcNp)break;vec4 pl=uDrcPl[i];float c=dot(pl.xyz,d),q=(pl.w*s-dot(pl.xyz,o))/(abs(c)<1e-4?1e-4:c);
if(c<0.){if(q>t0){t0=q;n0=pl.xyz;}}else if(q<t1){t1=q;n1=pl.xyz;}}
return t1>t0;}
// Distância da aresta mais próxima, para um ponto numa face.
float edge(vec3 x,vec3 nf,float s){if(uDrcNp<3.5)return 1.;float m=9.;for(int i=0;i<20;i++){if(float(i)>=uDrcNp)break;vec4 pl=uDrcPl[i];if(dot(pl.xyz,nf)>.995)continue;m=min(m,pl.w*s-dot(pl.xyz,x));}return max(m,0.);}
float inr(){if(uDrcNp<3.5)return .9;float m=9.;for(int i=0;i<20;i++){if(float(i)>=uDrcNp)break;m=min(m,uDrcPl[i].w);}return m;}

// Luz que atravessa a gema: um caminho por cor (dispersão), com reflexão interna.
float gemRay(vec3 P,vec3 D,vec3 N,float ior,int ch,out float ed){
vec3 r=refract(D,N,1./ior);float t0,t1;vec3 a,b;slab(P,r,1.,t0,t1,a,b);vec3 x=P+r*max(t1,0.);ed=edge(x,b,1.);
vec3 o=refract(r,-b,ior);if(dot(o,o)<.01){r=reflect(r,-b);slab(x+r*.002,r,1.,t0,t1,a,b);x+=r*max(t1,0.);ed=min(ed,edge(x,b,1.));o=refract(r,-b,ior);if(dot(o,o)<.01)o=reflect(r,-b);}
vec3 e=envO(o);return ch==0?e.r:ch==1?e.g:e.b;}
vec3 gem(vec3 P,vec3 D,vec3 N,float ior,float disp,out vec3 lines){float a,b,c;
vec3 g=vec3(gemRay(P,D,N,ior-disp,0,a),gemRay(P,D,N,ior,1,b),gemRay(P,D,N,ior+disp,2,c));
vec3 e=vec3(a,b,c);lines=smoothstep(vec3(.035),vec3(.0),e)+smoothstep(vec3(.13),vec3(.0),e)*.10;return g;}

// Purpurina: lascas espelhadas que piscam quando a luz bate de frente.
vec4 flakes(vec3 p,vec3 V,float sc,float dens){vec3 g=p*sc,id=floor(g),r=h3(id);if(r.x>dens)return vec4(0.);
vec3 q=fract(g)-(r.yzx*.5+.25);vec3 m=normalize(h3(id+7.3)-.5);float d=length(q)*(1.+.5*abs(dot(normalize(q+1e-4),m)));
float a=abs(dot(m,normalize(V+vec3(.5*sin(t*.9+r.y*6.),.5*cos(t*.7+r.z*6.),.4*sin(t*.5)))));float f=pow(a,18.);
return vec4(r,smoothstep(.24,.06,d)*(.10+3.2*f));}
float stars(vec3 p,float sc,float th,float sp){vec3 g=p*sc,id=floor(g);float r=h(id);if(r<th)return 0.;float d=length(fract(g)-(h3(id+3.)*.6+.2));
float tw=pow(.5+.5*sin(t*sp*(1.+r*2.)+r*60.),3.);return smoothstep(.22,0.,d)*(.25+1.6*tw);}
`,

/* --------------------------------------------- Vidente das Estrelas ------- */
videnteLib: /* glsl */`
float seg(vec3 d,vec3 a,vec3 b){vec3 k=normalize(cross(a,b));float pl=abs(dot(d,k));vec3 m=normalize(a+b);if(dot(d,m)<dot(a,m)-.002)return 1.;return pl;}
float gph(float g,out float fade){float c=fract((t+g*.97)/6.);fade=(1.-smoothstep(.74,.86,c))*smoothstep(0.,.03,c);fade=max(fade,boost);return max(smoothstep(.0,.55,c),boost);}
// Brilho de estrela com pontas de difração alinhadas à tela.
float flare(vec3 v,vec3 X,vec3 Y,float s){float x=abs(dot(v,X)),y=abs(dot(v,Y)),r=length(v);
float core=exp(-r*r/(s*s*.035))*1.6+exp(-r/(s*.22))*.35;float sp=exp(-x/(s*.03))*exp(-y/(s*.36))+exp(-y/(s*.03))*exp(-x/(s*.36));return core+sp*.8*exp(-r/(s*.55));}
vec3 constel(vec3 d,vec3 X,vec3 Y){float L=0.,G=0.,S=0.;
for(int e=0;e<NE;e++){vec3 E=CE[e];float fade;float pr=gph(E.z,fade);if(fade<.001)continue;float o=CO[e];float fe=sat((pr-o)/.12);if(fe<=0.)continue;
vec3 a=normalize(CP[int(E.x)]),b=normalize(CP[int(E.y)]);if(dot(d,a)+dot(d,b)<.6)continue;float sg=seg(d,a,b);if(sg>.06)continue;
float al=acos(clamp(dot(d,a),-1.,1.))/max(acos(clamp(dot(a,b),-1.,1.)),.001);float m=smoothstep(fe+.02,fe-.02,al);
float tip=exp(-abs(al-fe)*14.)*step(fe,.999);
L+=smoothstep(.0085,.0025,sg)*m*fade;G+=exp(-sg*70.)*m*fade*(.35+tip*3.);}
for(int k=0;k<NP;k++){float fade;float pr=gph(CG[k],fade);if(fade<.001)continue;vec3 c=normalize(CP[k]);vec3 v=d-c;if(dot(v,v)>.05)continue;
float ap=smoothstep(CPO[k],CPO[k]+.06,pr);float tw=.85+.15*sin(t*4.+float(k)*2.);S+=flare(v,X,Y,.13)*ap*fade*tw;}
return vec3(.42,.6,1.)*(sat(L)*.85+sat(G)*.38)+vec3(.80,.90,1.)*S*1.1;}
// Campo de estrelas numa esfera, em profundidade.
vec3 field(vec3 u,vec3 X,vec3 Y,float sc,float dens,float sz){vec3 g=u*sc,id=floor(g),r=h3(id);if(r.x>dens)return vec3(0.);
vec3 c=normalize((id+.5+(r.yzx-.5)*.4)/sc);vec3 v=(u-c)*sc;float lim=smoothstep(.62,.25,length(v));if(lim<=0.)return vec3(0.);
float mag=.25+pow(r.y,5.)*2.2;float tw=.62+.38*sin(t*(1.2+r.z*3.)+r.x*300.);
vec3 k=mix(vec3(1.,.8,.62),vec3(.6,.76,1.),smoothstep(.1,.5,r.z));return k*flare(v,X,Y,sz*(.6+mag*.45))*mag*tw*lim;}
`,
vidente: /* glsl */`
vec3 r=refract(D,N,1./1.38);float t0,t1;vec3 a,b;slab(P,r,1.,t0,t1,a,b);t1=clamp(t1,.05,2.);
vec3 X=normalize(cross(D,U)),Y=cross(X,D);vec3 ax=normalize(vec3(.25,1.,.15));
// Galáxia: volume de gás com braços em espiral, poeira escura e núcleo claro.
vec3 acc=vec3(0.);float tr=1.;float jit=h(P*97.+fract(t)*0.);float st=min(t1,1.7)/15.;
for(int k=0;k<15;k++){vec3 p=P+r*st*(float(k)+.15+.7*jit);float y=dot(p,ax);vec3 q=p-ax*y;float R=length(q);
float s0=2.6*exp(-R*1.1)+t*.07;float cs=cos(s0),sn=sin(s0);vec3 w=q*cs+cross(ax,q)*sn+ax*y*1.5;
vec3 wp=w*1.7+vec3(0.,t*.03,0.);float wr=n(wp*1.15+5.2);float g=fbm3(wp+wr*1.5);
float gas=smoothstep(.44,.80,g);float dust=smoothstep(.52,.75,n(wp*2.3-wr*2.+9.));
float hue=n(w*1.1+20.+t*.02);vec3 c=mix(vec3(.02,.07,.55),vec3(.32,.06,.85),smoothstep(.35,.62,hue));c=mix(c,vec3(.02,.45,.95),smoothstep(.6,.8,wr)*.65);
c=mix(c,vec3(.95,.22,.75),smoothstep(.66,.9,g)*smoothstep(.5,.7,hue)*.7);
float core=exp(-R*R*7.-y*y*30.);
acc+=tr*st*((c*gas*1.9+vec3(.002,.007,.055)*1.2)*(1.-dust*.8)*(1.+boost*.9)+vec3(.55,.65,1.)*core*.55);
tr*=1.-st*(.45+dust*gas*2.2);}
col=acc;
// Estrelas em três profundidades e constelações logo abaixo da superfície.
vec3 u1=normalize(P+r*.05),u2=normalize(P+r*min(.30,t1*.5)),u3=normalize(P+r*min(.60,t1*.8));
vec3 s=field(u1,X,Y,5.,.36,.2)*.8+field(u2,X,Y,9.,.42,.2)*.8+field(u3,X,Y,15.,.45,.2)*.5+field(u2.zxy,X.zxy,Y.zxy,24.,.4,.26)*.3;
s+=constel(normalize(P+r*.035),X,Y);
s*=smoothstep(.12,.6,-dot(D,N));col+=s*(1.+boost*2.2)+vec3(.05,.10,.9)*boost*.35;
// Vidro: arestas prismáticas, película iridescente e reflexos.
vec3 ln;vec3 g=gem(P,D,N,1.45,.035,ln);col+=g*vec3(.18,.24,.5)*.4+ln*vec3(.20,.27,.8)*.30;
float F=fres(D,N);float rim=pow(1.-sat(-dot(D,N)),2.2);vec3 ir=mix(vec3(.2,.45,1.),rainbow(rim*.8+dot(N,ax)*.35+t*.04),.45);
col+=ir*rim*rim*.45+envO(reflect(D,N))*(F+.035);
return vec4(col,1.);
`,

/* --------------------------------------------- Elixir de Seivarina -------- */
elixirLib: /* glsl */`
float level(vec3 p,vec3 W,vec3 S,vec3 T){float A=.2+max(amp,boost*1.5);float x=dot(p,S),z=dot(p,T);
return .3+A*(.16*sin(t*1.6+x*3.)+.09*sin(t*2.7+z*4.))+amp*(.85*x*sin(t*4.5)+.55*z*cos(t*3.7)+.14*sin(t*9.+x*6.))+.012*sin(t*3.1+x*11.+z*7.);}
`,
elixir: /* glsl */`
vec3 W0=W;W=normalize(U+W*.35);vec3 S=normalize(cross(W,vec3(.3,.1,.9))),T=cross(W,S);
vec3 r=refract(D,N,1./1.46);float t0,t1;vec3 n0,n1;float WALL=.84;bool hit=slab(P,r,WALL,t0,t1,n0,n1)&&t1>0.;
vec3 ln;vec3 g=gem(P,D,N,1.5,.02,ln);
vec3 glass=vec3(.62,.72,.66);vec3 acc=vec3(0.);float tr=1.;float op=.30;
if(hit){t0=max(t0,0.);float st=(t1-t0)/20.;float inL=0.,prev=0.;bool was=false;
for(int k=0;k<21;k++){float tk=t0+st*float(k);vec3 p=P+r*tk;float gap=level(p,W,S,T)-dot(p,W);bool liq=gap>0.;float ds=k==0?0.:st;
if(k==0)acc+=vec3(1.,.55,.08)*exp(-abs(gap)*60.)*.5;// menisco na parede da frente
if(liq!=was&&k>0){// cruzou a superfície do líquido: acha o ponto exato
float ta=tk-st*gap/(gap-prev+(gap>prev?1e-4:-1e-4));ta=clamp(ta,tk-st,tk);vec3 q=P+r*ta;float e=.02;vec3 nn=normalize(W-S*(level(q+S*e,W,S,T)-level(q-S*e,W,S,T))/(2.*e)-T*(level(q+T*e,W,S,T)-level(q-T*e,W,S,T))/(2.*e));
if(dot(nn,r)>0.)nn=-nn;float f=.05+.95*pow(1.-sat(-dot(r,nn)),4.);float men=smoothstep(.12,.0,edge(q,vec3(0.),WALL));
acc+=tr*(envO(reflect(r,nn))*(f*.8+.05)+vec3(1.,.50,.07)*(.10+men*.7));tr*=1.-f*.4;ds=liq?tk-ta:ta-tk+st;}
was=liq;prev=gap;
if(!liq){acc+=tr*vec3(.035,.032,.016)*ds;tr*=1.-ds*.06;continue;}
inL+=ds;
vec3 q=p*1.9-W*t*.10;vec3 w=vec3(n(q+t*.22),n(q+4.+t*.1),n(q-7.-t*.16));float m=n(q*1.15+w*2.7);
// Seiva perolada: véus dourados girando dentro do âmbar.
float v=pow(1.-abs(2.*m-1.),5.);float v2=pow(1.-abs(2.*n(q*2.2-w*3.2+m)-1.),8.);float veil=smoothstep(.35,.72,w.x*.6+m*.4);
vec3 amber=mix(vec3(1.,.23,.004),vec3(.22,.020,.0003),sat(inL*.95));
vec3 c=amber*(.16+1.05*veil)+vec3(1.,.42,.025)*(v*1.5+v2*1.2)*(.25+veil);
vec4 fl=flakes(p-W*t*.05,D,13.,.15);c+=vec3(1.,.74,.26)*fl.a*2.6;
// Bolhas subindo
vec3 bg=(p-W*t*.28)*5.5;vec3 id=floor(bg);vec3 rr=h3(id+2.);if(rr.x<.15){vec3 bc=fract(bg)-.5-(rr.yzx-.5)*.45;float bd=length(bc),br=.11+.15*rr.y;float ring=smoothstep(br,br*.72,bd)*smoothstep(br*.35,br*.95,bd);
c+=vec3(1.,.72,.25)*ring*2.6+vec3(5.)*smoothstep(.055,.0,length(bc-W*br*.55+S*br*.3));}
c*=1.+boost*.9;acc+=tr*c*ds*1.75;tr*=exp(-ds*1.9);}
// Parede de vidro interna: linha de luz nas arestas da cavidade
vec3 xi=P+r*t0;float ie=edge(xi,n0,WALL);acc+=vec3(1.,.86,.6)*(smoothstep(.018,.0,ie)*.30+smoothstep(.09,.0,ie)*.07);
acc+=envO(reflect(r,n0))*.05;op=sat(.5+(1.-tr)*.85);}
acc=max(mix(vec3(dot(acc,vec3(.35,.5,.15))),acc,1.38),0.);col=acc+glass*(g*.12+ln*.07)+vec3(.040,.058,.046)*(1.-op);
float F=fres(D,N);float rim=pow(1.-sat(-dot(D,N)),2.4);
col+=mix(vec3(.8,.95,.85),vec3(1.,.72,.32),smoothstep(.4,-.4,dot(P,W)))*rim*rim*.35;
col+=envO(reflect(D,N))*(F*1.1+.05);
return vec4(col,sat(op+rim*.35+F));
`,

/* --------------------------------------------- Surto de Mana -------------- */
mana: /* glsl */`
vec3 r=refract(D,N,1./1.4);float t0,t1;vec3 n0,n1;slab(P,r,.97,t0,t1,n0,n1);t0=max(t0,0.);t1=max(t1,t0+.02);
W=normalize(U+W*.35);float sp=t*(.75+boost*2.2);vec3 A=normalize(cross(W,vec3(.2,.3,1.))),B=cross(W,A);
vec3 acc=vec3(0.);float tr=1.;float st=(t1-t0)/22.;float jit=h(P*83.)*.35+.3;
for(int k=0;k<22;k++){vec3 p=P+r*(t0+st*(float(k)+.1+.8*jit));float y=dot(p,W),R=length(p);
// Redemoinho: fogo e água giram um em volta do outro.
float an=sp+R*2.2-y*.9;vec3 ax=A*cos(an)+B*sin(an);vec3 bx=cross(W,ax);
vec3 w=vec3(dot(p,ax),y,dot(p,bx));vec3 wv=vec3(n(w*2.+t*.5),n(w*2.+7.-t*.4),n(w*2.-5.+t*.3))-.5;
float side=w.x+wv.x*.95+.10*sin(y*5.+t*2.);float fz=smoothstep(-.06,.12,side);float wz=1.-fz;
// Fogo: línguas que sobem, do vermelho profundo ao branco quente
vec3 c=vec3(0.);float dn=0.;
if(fz>.01){vec3 q=vec3(w.x,w.y*.75-t*1.35,w.z)*2.3+wv*2.1;float f=fbm2(q);float heat=smoothstep(.42,.80,f+.10*side);
vec3 cf=vec3(1.5,.075,.002)*heat+vec3(1.5,.42,.012)*heat*heat+vec3(1.4,1.,.35)*pow(heat,5.)*1.5;
vec4 e=flakes(p-W*t*.55+wv*.2,D,11.,.10);cf+=vec3(1.,.55,.14)*e.a*5.;c+=cf*fz*2.2;dn+=(.22+heat)*fz;c+=vec3(.10,.004,.0)*fz;}
// Água: teia de cáusticas correndo no azul
if(wz>.01){vec3 q=vec3(w.x+t*.35,w.y+t*.5,w.z)*2.1+wv*1.9;float a1=1.-abs(2.*n(q)-1.),a2=1.-abs(2.*n(ROT*q*1.7+t*.4)-1.);float ca=pow(a1,6.)+pow(a2,8.)*.75+pow(a1*a2,5.)*2.2;
vec3 cw=vec3(.0,.018,.26)*.6+vec3(.006,.27,1.25)*ca+vec3(.35,.85,1.2)*pow(sat(ca*.62),3.)*1.5;
vec4 e=flakes(p+W*t*.25+wv*.25,D,12.,.12);cw+=vec3(.35,.8,1.)*e.a*4.2;c+=cw*wz*1.9;dn+=(.30+ca*.8)*wz;}
// Onde se tocam nasce a mana: fio de luz lilás e branco
float br=exp(-abs(side-.03)*10.);float arc=pow(1.-abs(2.*n(w*4.2+wv*3.+t*1.3)-1.),7.);c+=vec3(.42,.20,1.3)*br*(.02+arc*1.3);dn+=br*.5;
acc+=tr*c*st*(1.+boost*1.8);tr*=1.-min(st*(.4+dn*4.2),.9);}
col=max(mix(vec3(dot(acc,vec3(.25,.6,.15))),acc,1.28),0.);
vec3 ln;vec3 g=gem(P,D,N,1.45,.05,ln);col+=g*vec3(.35,.5,.85)*.3+ln*vec3(.20,.42,1.)*.22;
float F=fres(D,N);float rim=pow(1.-sat(-dot(D,N)),2.);vec3 rb=rainbow(rim*1.4+dot(N,vec3(.5,.9,.3))*.5+t*.05);
col+=mix(vec3(.12,.42,1.),rb,.5)*(rim*rim*.4+.01);
vec4 e=flakes(P,D,24.,.16);col+=mix(vec3(.5,.8,1.),rainbow(e.x*7.),.45)*e.a*.75;
col+=envO(reflect(D,N))*(F+.045);
return vec4(col,sat(.72+(1.-tr)*.45+rim*.3));
`,

/* --------------------------------------------- Corte de Vento ------------- */
ventoLib: /* glsl */`
// Rajada: fita que afina na cauda, com fios finos acompanhando.
float gust(float ph,float run,float wd){float x=(fract(ph/6.28318)-.5)*6.28318;float tail=smoothstep(.05,1.,run);float w=wd*(.15+.85*tail);
float body=smoothstep(w,w*.25,abs(x))*(.45+.55*smoothstep(-w,w,x));float f1=smoothstep(.045,.0,abs(x-w*1.9)),f2=smoothstep(.035,.0,abs(x+w*1.7));
return (body+(f1*.55+f2*.35)*tail)*tail*smoothstep(1.,.93,run);}
`,
vento: /* glsl */`
vec3 r=refract(D,N,1./1.12);vec3 acc=vec3(0.);float ri=max(inr(),.6);float spin=t*(1.7+boost*3.);
for(int i=0;i<5;i++){float fi=float(i);float rL=ri*(1.08-fi*.19);vec3 ax=normalize(vec3(.35*sin(fi*2.1),1.,.35*cos(fi*1.7)));vec3 X=normalize(cross(ax,vec3(.2,.1,1.))),Z=cross(X,ax);
float b=dot(P,r),c=dot(P,P)-rL*rL,q=b*b-c;if(q<0.)continue;q=sqrt(q);
for(int s=0;s<2;s++){vec3 x=P+r*(s==0?-b-q:-b+q);float a=atan(dot(x,Z),dot(x,X)),y=dot(x,ax)/rL;float sg=mod(fi,2.)<.5?1.:-1.;a*=sg;
float ph=a*2.+y*3.1+sin(y*4.+fi*2.+t*.6)*.35-spin*(1.+fi*.22)+fi*2.1;float run=fract((a-spin*1.25+fi*1.3+y*.5)/6.28318*2.);
float g=gust(ph,run,.62)*smoothstep(.98,.5,abs(y));vec3 k=(i==2)?vec3(1.15,.012,.03):(i==1?vec3(.30,.60,1.1):(i==4?vec3(.95,.03,.05):vec3(.62,.68,.78)));
acc+=k*g*(s==0?1.35:.3)*(1.-fi*.10);}}
// Lâminas: corte limpo, com fio branco, rastro vermelho e clarão na ponta
for(int j=0;j<2;j++){float per=mix(1.05,.22,boost);float tj=t/per+float(j)*.5;float cy=floor(tj)+float(j)*51.;float pq=fract(tj);
vec3 sn=normalize(h3(vec3(cy,1.,2.))-.5);vec3 sa=normalize(cross(sn,vec3(.2,1.,.3)));vec3 x=P+r*.06;float curve=dot(x,sn)-.10*dot(x,sa)*dot(x,sa)+.03;
float hd=mix(-1.5,1.7,1.-pow(1.-sat(pq/.22),3.));float along=dot(x,sa)-hd;float body=smoothstep(.0,-.05,along)*smoothstep(-2.2,-.1,along);float fd=1.-smoothstep(.16,.62,pq);
float wd=.030*fd+.004;acc+=(vec3(3.2,3.3,3.5)*smoothstep(wd,wd*.3,abs(curve))+vec3(1.5,.02,.05)*exp(-abs(curve)*24.)*1.1)*body*fd;
acc+=vec3(3.,2.6,2.6)*exp(-length(vec2(along,curve))*13.)*(1.-smoothstep(.12,.24,pq));}
acc*=1.+boost*1.4;
// Vidro fumê com as facetas de trás visíveis
vec3 ln;vec3 g=gem(P,D,N,1.48,.012,ln);float sm=fbm2(P*1.6+r*.5+vec3(0.,t*.12,t*.05));
col=vec3(.012,.014,.020)+vec3(.014,.017,.026)*smoothstep(.35,.8,sm)+g*vec3(.22,.24,.28)*.62+ln*vec3(.30,.33,.38)*.14+acc;
float F=fres(D,N);float rim=pow(1.-sat(-dot(D,N)),2.3);col+=mix(vec3(.72,.82,1.),vec3(1.,.12,.14),smoothstep(.35,.9,sm)*.5)*rim*rim*.3;
col+=envO(reflect(D,N))*(F*1.1+.05);
return vec4(col,sat(.86+dot(acc,vec3(.3))+rim*.2));
`,

/* --------------------------------------------- Olhar da Draconisa --------- */
draconisaLib: /* glsl */`
// Escamas: distância às duas células mais próximas (borda) e identidade.
vec3 scales(vec3 p){vec3 ci=floor(p),f=fract(p);float a=9.,b=9.;float id=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vec3 o=vec3(i,j,k);vec3 rr=h3(ci+o);vec3 q=o+rr*.8+.1-f;float d=dot(q,q);if(d<a){b=a;a=d;id=rr.x;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b)-sqrt(a),id);}
vec3 gazeAt(float k){vec3 q=h3(vec3(k,3.,9.))-.5;return q*vec3(.62,.46,.62);}
// Olho: globo de raio R; devolve a cor e o quanto é olho.
vec3 dragonEye(vec3 nn,vec3 rd,vec3 toC,vec3 U){
float gt=t*.55,gk=floor(gt),gf=smoothstep(.0,.16,fract(gt));vec3 ga=mix(gazeAt(gk-1.),gazeAt(gk),gf)*(1.-boost);
ga*=1.-drunk;vec3 sU=normalize(U-toC*dot(U,toC)),sX=cross(sU,toC);ga+=drunk*(sX*(.36*cos(t*2.1)+.08*sin(t*5.3))+sU*(.20*sin(t*2.1)-.06));
vec3 g=normalize(toC+ga+vec3(.05*sin(t*.9),.04*sin(t*1.3+1.),.04*sin(t*.6)));
vec3 xa=normalize(cross(U,g)),ya=cross(g,xa);float lx=dot(nn,xa),ly=dot(nn,ya),lz=dot(nn,g);float ang=acos(clamp(lz,-1.,1.));
// Íris atrás da córnea: o raio entra e encontra um disco mais fundo (profundidade real)
vec3 ri=refract(rd,nn,.78);float pd=.66;float s=(pd-lz)/min(dot(ri,g),-.12);vec3 ip=nn+ri*max(s,0.);vec2 q=vec2(dot(ip,xa),dot(ip,ya))/.80;q+=drunk*.045*vec2(sin(q.y*6.+t*3.1),cos(q.x*6.+t*2.6));float rr=length(q),an=atan(q.y,q.x);
float dil=.105+.045*sin(t*.8)+.02*sin(t*2.3)+boost*.34+drunk*(.13+.07*sin(t*1.7));float lens=1.-q.y*q.y/.80;float px=abs(q.x)-dil*max(lens,0.);float pup=smoothstep(.028,-.022,px)*step(0.,lens);
vec2 cd=q/max(rr,.001);float fb=n(vec3(cd*9.,rr*2.2+3.)),fc=n(vec3(cd*24.,rr*3.5)),fd=n(vec3(cd*4.,rr*5.-1.));
float fib=.42+.75*pow(1.-abs(2.*fb-1.),1.6)*.8+.55*pow(fc,2.);
vec3 ic=mix(vec3(.35,.85,.03),vec3(.02,.72,.16),smoothstep(.10,.55,rr));ic=mix(ic,vec3(.004,.20,.075),smoothstep(.5,.98,rr));
ic*=fib;ic*=1.-.55*smoothstep(.55,.8,fd)*smoothstep(.2,.5,rr);
float top=smoothstep(-.35,.85,q.y);ic*=.40+1.25*top;ic+=vec3(.10,.95,.30)*top*top*smoothstep(1.,.4,rr)*.55*fib;
ic+=vec3(.75,1.,.10)*exp(-max(px,0.)*15.)*.42*step(0.,lens)*(1.-pup);
ic*=1.-.93*smoothstep(.80,1.02,rr);
ic+=vec3(.12,1.,.14)*boost*(.75*exp(-max(px,0.)*7.)+.07)*(1.-pup);
vec3 c=mix(ic*1.25,vec3(.001,.004,.002)+vec3(.01,.16,.03)*boost*.25,pup);
// Pálpebra de escamas em volta, e um piscar de vez em quando
float bt=mod(t,6.7);float bl=(smoothstep(0.,.09,bt)-smoothstep(.13,.30,bt))*(1.-boost);float lid=smoothstep(.97,1.07,rr);
float open=mix(1.05,-.05,bl);lid=max(lid,smoothstep(open-.02,open+.03,abs(q.y+.0)+q.x*q.x*.22*(1.-bl)));
if(drunk>.0){float hv=mix(1.2,.30+.15*sin(t*.83)+.08*sin(t*2.3),drunk);lid=max(lid,smoothstep(hv-.02,hv+.035,q.y+.16*q.x));float lo=mix(1.2,.66,drunk);lid=max(lid,smoothstep(lo-.02,lo+.04,-q.y+.10*q.x*q.x));}
if(lid>.002){vec3 sc=scales(nn*7.5);float bump=smoothstep(.0,.20,sc.y);vec3 cc=mix(vec3(.001,.020,.010),mix(vec3(.004,.085,.035),vec3(.012,.17,.05),sc.z),bump*(1.-sc.x*.65));
vec3 bn=normalize(nn+(h3(vec3(sc.z*91.,2.,5.))-.5)*.45);cc+=envO(reflect(rd,bn))*vec3(.10,.24,.13)*bump*.55;cc*=.55+.7*smoothstep(-.6,.8,ly);cc+=drunk*vec3(.55,.05,.06)*smoothstep(1.35,.55,rr)*(.35+.65*bump);cc*=1.-.6*exp(-max(rr-1.,0.)*9.)*(1.-bl);c=mix(c,cc,lid);}
// Película úmida 
float wet=.03+.97*pow(1.-sat(-dot(rd,nn)),5.);c+=envO(reflect(rd,nn))*(wet+.05)*(1.-lid*.75);
return c;}
`,
// Só no dado de Medo (usa os uniforms do material); o olho solto do Surto de Mana não precisa disto.
draconisaDrink: /* glsl */`
// Seivarina servida dentro do dado de Medo; te = distância até o olho (que boia lá dentro).
float drinkLv(vec3 p,vec3 S,vec3 T){float x=dot(p,S),z=dot(p,T),k=uDrcDrink.z;return mix(-1.12,.60,uDrcDrink.x)+k*(.62*x*sin(t*4.1)+.10*sin(x*7.+t*8.)+.07*sin(z*8.-t*6.3))+.010*sin(t*3.+x*11.+z*7.);}
vec3 drink(vec3 P,vec3 rd,vec3 G,float te,vec3 back){vec3 S=normalize(cross(G,vec3(.3,.1,.9))),T=cross(G,S);float t0,t1;vec3 a,b;if(!slab(P,rd,.93,t0,t1,a,b)||t1<0.)return back;
t0=max(t0,0.);float te2=min(t1,te);float ey=te<8.?1.:0.;if(te2<=t0)te2=t0+.02;float st=(te2-t0)/15.;vec3 acc=vec3(0.);float tr=1.,prev=0.;bool was=false;
for(int k=0;k<16;k++){float tk=t0+st*float(k);vec3 p=P+rd*tk;float gap=drinkLv(p,S,T)-dot(p,G);bool liq=gap>0.;float ds=k==0?0.:st;
if(k==0){acc+=vec3(1.,.55,.08)*exp(-abs(gap)*48.)*.75;float fo=smoothstep(.13,.0,gap)*step(0.,gap);acc+=vec3(1.,.74,.34)*fo*(.35+.65*n(p*22.+t*.7))*.55;}
if(liq!=was&&k>0){float f=.25;acc+=tr*vec3(1.,.55,.10)*(.20+.55*smoothstep(.12,0.,edge(p,vec3(0.),.93)));tr*=.86;ds=st*.5;}
was=liq;prev=gap;if(!liq)continue;
vec3 q=p*1.9-G*t*.12;vec3 w=vec3(n(q+t*.24),n(q+4.+t*.1),n(q-7.-t*.18));float m=n(q*1.15+w*2.7);float v=pow(1.-abs(2.*m-1.),5.);float veil=smoothstep(.35,.72,w.x*.6+m*.4);
vec3 c=mix(vec3(1.,.30,.010),vec3(.55,.09,.001),sat((tk-t0)*1.6))*(.35+1.05*veil)+vec3(1.,.44,.03)*v*1.2;
vec3 bg=(p-G*t*.55)*5.2;vec3 id=floor(bg);vec3 rr=h3(id+2.);if(rr.x<.26){vec3 bc=fract(bg)-.5-(rr.yzx-.5)*.45;float bd=length(bc),br=.10+.15*rr.y;c+=vec3(1.,.74,.30)*smoothstep(br,br*.72,bd)*smoothstep(br*.35,br*.95,bd)*3.2+vec3(5.)*smoothstep(.055,0.,length(bc-G*br*.5+S*br*.3));}
acc+=tr*c*ds*mix(1.75,.40,ey);tr*=exp(-ds*mix(1.55,.75,ey));}
return acc+tr*back*mix(vec3(1.),vec3(1.45,1.22,.72),ey*sat(uDrcDrink.x*2.));}
`,
draconisa: /* glsl */`
vec3 rd=refract(D,N,1./1.12);float R=.66;float fill=uDrcDrink.x;vec3 Pe=P-normalize(U+W*.35)*uDrcDrink.w;float b=dot(Pe,rd),cc=dot(Pe,Pe)-R*R,h2=b*b-cc;if(noeye>.5)h2=-1.;
vec3 rg=refract(D,N,1./1.5);float t0,t1;vec3 n0,n1;slab(P,rg,1.,t0,t1,n0,n1);t1=max(t1,.02);
vec3 ln;vec3 g=gem(P,D,N,1.55,.03,ln);
// Esmeralda: verde que se aprofunda com a espessura, com inclusões
float jar=fbm2(P*2.1+rg*.35);vec3 em=mix(vec3(.0,.030,.009),vec3(.0,.120,.032),smoothstep(.3,.75,jar));
vec3 gm=em*(.55+.35*exp(-t1))+g*vec3(.02,.50,.11)*.32+ln*vec3(.02,.55,.12)*.20;float a=.78;
if(h2>0.){float tt=-b-sqrt(h2);vec3 nn=normalize(Pe+rd*tt);vec3 e=dragonEye(nn,rd,normalize(C),normalize(U));if(fill>0.)gm=mix(gm,vec3(.02,.05,.03)+g*vec3(.10,.22,.13),.7*sat(fill*4.));
float ed=smoothstep(.0,.05,h2);float th=sat(tt*1.1);e=mix(e,e*vec3(.45,1.,.55)+em*.35,th*.45);
gm=mix(gm,e+ln*vec3(.02,.30,.08)*.18+g*vec3(.02,.16,.06)*.3,ed);a=mix(a,1.,ed);}
col=gm;
if(fill>0.)col=drink(P,rd,normalize(U+W*.35),h2>0.?max(-b-sqrt(h2),0.):9.,col);
// Purpurina verde em profundidade e na superfície
vec3 gl=vec3(0.);for(int k=0;k<4;k++){float fk=float(k);vec3 q=P+rg*(.03+fk*.085);vec4 e=flakes(q+fk*3.1,D,15.+fk*3.,.20);gl+=mix(vec3(.10,1.,.28),vec3(.62,1.,.12),e.y)*e.a*(1.05-fk*.18);}
vec4 e2=flakes(P,D,30.,.18);gl+=mix(vec3(.25,1.,.45),vec3(.75,1.,.35),e2.y)*e2.a*.85;col+=gl*2.2*(1.-.8*sat(fill*3.));
if(boost>.01){float br=0.;for(int k=0;k<9;k++){vec3 q=P+rd*(.05+float(k)*.09);if(length(q)>1.)break;vec3 qq=q*2.2-W*t*2.;br+=smoothstep(.5,.85,n(qq+vec3(n(qq+t),n(qq-3.),0.)*2.))*(1.-length(q));}col+=vec3(.14,1.,.10)*br*br*.16*boost;}
float F=fres(D,N);float fr2=pow(1.-sat(-dot(D,N)),2.);vec3 rb=mix(vec3(.02,.55,.20),mix(vec3(.45,1.,.08),vec3(.02,.70,.55),.5+.5*sin(fr2*7.+t*.4)),.5+.5*sin(dot(N,vec3(4.,7.,3.))+t*.3));
col+=rb*fr2*fr2*.35+envO(reflect(D,N))*(F*1.1+.05);
if(melt>0.){col=mix(col,vec3(.006,.68,.085)*(.25+n(P*4.+vec3(0.,-t*1.5,0.))*1.1),melt*.7)+vec3(.17,1.,.27)*melt*.4*fr2;a=max(a,.6+melt*.35);}
if(coat>0.){float upv=dot(normalize(P),W);float front=1.-2.3*coat;float drip=(n(vec3(atan(P.z,P.x)*3.,0.,t*.7*(1.-hard)))-.5)*.5;float cov=smoothstep(front-.06,front+.06,upv+drip);
vec3 resin=mix(vec3(1.,.48,.025),vec3(.63,.17,.003),n(P*3.+vec3(0.,t*.8*(1.-hard),0.)));resin+=vec3(1.,.78,.33)*pow(fr2,1.2)*.8+envO(reflect(D,N))*.12;
resin=mix(resin,resin*.5+col*.4,hard);col=mix(col,resin,cov*.88);a=max(a,cov);}
return vec4(col,max(a,.55+fr2*.4));
`,

// Face interna do dado cortado: esmeralda maciça e o olho partido ao meio.
draconisaCut: /* glsl */`
vec4 drcSection(vec3 X,vec3 D,vec3 N){float r=length(X);vec3 Y=normalize(cross(N,vec3(.31,.8,.2))),Z=cross(N,Y);vec2 q=vec2(dot(X,Y),dot(X,Z));float a=atan(q.y,q.x);
vec3 c=mix(vec3(.0,.07,.022),vec3(.005,.24,.07),fbm2(X*3.2))*(.7+.5*n(X*9.));c+=vec3(.2,1.,.35)*flakes(X,D,16.,.2).a*.8;
float e=edge(X,N,1.);c+=vec3(.05,.6,.2)*exp(-e*16.)*.8;
if(r<.66){float k=r/.66;float fib=pow(1.-abs(2.*n(vec3(cos(a)*7.,sin(a)*7.,k*2.))-1.),2.);
vec3 gel=mix(vec3(.10,.95,.16),vec3(.01,.30,.10),smoothstep(.05,.85,k))*(.55+.75*fib);gel+=vec3(.75,1.,.15)*exp(-k*k*9.)*.7;
gel=mix(gel,vec3(.004,.02,.01),smoothstep(.10,.045,abs(q.x)/(1.02-k*.9+.02))*step(k,.92)*.92);
gel=mix(gel,vec3(.35,.72,.36),smoothstep(.86,.90,k)*smoothstep(1.,.965,k)*.75);gel*=1.-.6*smoothstep(.965,1.,k);c=gel;}
c+=envO(reflect(D,N))*(fres(D,N)+.09);c+=(vec3(1.3,1.1,1.1)*exp(-e*34.)+vec3(1.2,.05,.05)*exp(-e*7.)+vec3(.5,.02,.03))*uDrcHeat;
return vec4(c,1.);}
`,
};
