// Críticos, versão 2: shaders dos efeitos.
//
// Cada crítico é desenhado num plano voltado para a câmera, com raios em
// perspectiva real. O espaço dos efeitos é medido em raios do dado (R):
//   origem = centro do dado de Medo   X = direção do ataque
//   Z = para a câmera                 Y = perpendicular aos dois
// e = segundos desde o início; o golpe acerta em e = 1.

import { GLSL } from "./glsl.mjs";

export const VS_FX = `uniform vec3 fx0,fx1,fx2,fo;uniform float fR;varying vec3 vQ;
void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 d=(w.xyz-fo)/fR;vQ=vec3(dot(d,fx0),dot(d,fx1),dot(d,fx2));gl_Position=projectionMatrix*viewMatrix*w;}`;

const HEAD = `uniform vec3 uOff;uniform vec2 uDir;uniform float t,e,D;uniform vec3 fx0,fx1,fx2,uCam,uW,uO0,uO1,uO2,uUp,uMid,uHalf;uniform float uEx,uEz;uniform vec4 uDrcPl[20];uniform float uDrcNp;varying vec3 vQ;
mat3 drcM;const float boost=0.,drunk=0.;
${GLSL.lib}
float smin(float a,float b,float k){float q=max(k-abs(a-b),0.)/k;return min(a,b)-q*q*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
vec3 toObj(vec3 p){return vec3(dot(p,uO0),dot(p,uO1),dot(p,uO2));}
// Dado de Medo como sólido, com quinas arredondadas por k.
float poly(vec3 p,float k){vec3 q=toObj(p);if(uDrcNp<3.5)return length(p)-.86;float d=-9.;for(int i=0;i<20;i++){if(float(i)>=uDrcNp)break;d=smax(d,dot(q,uDrcPl[i].xyz)-uDrcPl[i].w,k);}return d;}
float seg2(vec2 p,vec2 a,vec2 b,out float s){vec2 v=b-a;s=clamp(dot(p-a,v)/dot(v,v),0.,1.);return length(p-a-v*s);}
float star(vec2 p,float s){float r=length(p);p=abs(p);return exp(-r*r/(s*s*.02))*2.2+exp(-r/(s*.16))*.5+(exp(-p.x/(s*.02))*exp(-p.y/(s*.42))+exp(-p.y/(s*.02))*exp(-p.x/(s*.42)))*1.1;}
float bump(float x,float a,float b){return sat(x/a)*exp(-max(x-a,0.)*b)*step(0.,x);}
`;
// Saída pré-multiplicada: col = luz, a = o quanto cobre. O alfa nunca fica abaixo do brilho,
// para o efeito não escurecer nem estourar a tela transparente do Dice So Nice.
export const wrap = (own, main) => `${HEAD}${own}
void main(){drcM=mat3(fx0,fx1,fx2);vec3 q=vQ,rd=normalize(vQ-uCam);vec3 col=vec3(0.);float a=0.;
${main}
col=max(col,vec3(0.));col=mix(col,.65+.35*(1.-exp(-(col-.65)/.35)),step(.65,col));
vec2 bd=abs(vQ.xy-uMid.xy)-uHalf.xy;float vg=smoothstep(0.,-1.6,max(bd.x,bd.y));col*=vg;a*=vg;
float m=max(col.r,max(col.g,col.b));gl_FragColor=vec4(col,clamp(max(a,pow(m,.4545)*.72),0.,1.));gl_FragColor=linearToOutputTexel(gl_FragColor);}`;

/* ---------------------------------------------- Vidente das Estrelas ------ */
const VID_OWN = `
vec2 node(float i){float s=i/7.;return vec2(mix(-D,0.,s),(h(vec3(i,3.,1.))-.5)*2.1*sin(3.14159*s)*min(1.,D*.25));}
vec3 disk(vec2 p){float kk=e-1.;float grow=ease2(kk/.9)*(1.-ease2((e-2.75)/.42));if(grow<.01)return vec3(0.);p.y*=1.25;float r=length(p)/grow,an=atan(p.y,p.x);
float sw=an+2.6*log(r+.12)-kk*3.4*(1.+.6*ease2((e-2.3)/.8));vec2 u=vec2(cos(sw),sin(sw))*r;float f=fbm3(vec3(u*1.9,kk*.35));float arm=pow(.5+.5*cos(sw*2.),2.2);
float g=smoothstep(.30,.85,f*.75+arm*.42)*smoothstep(2.75,.7,r);float dust=smoothstep(.5,.72,n(vec3(u*4.2,3.)));
vec3 c=mix(vec3(.03,.22,1.05),vec3(.34,.07,.95),smoothstep(.9,2.3,r+f*.9));c=mix(c,vec3(1.,.25,.65),smoothstep(.62,.85,f)*.6);c=mix(c,vec3(.75,.85,1.),exp(-r*r*3.2)*.85);
float st=0.;vec3 gg=vec3(u*7.,1.);vec3 id=floor(gg);vec3 rr=h3(id);if(rr.x<.45){vec2 z=fract(gg.xy)-.5-(rr.yz-.5)*.5;st=exp(-dot(z,z)*90.)*(.4+.6*sin(t*6.+rr.y*40.))*smoothstep(2.9,1.2,r);}
return (c*g*(1.-dust*.65)*2.1+vec3(.8,.88,1.)*(exp(-r*r*9.)*1.5+st*1.8))*min(1.,grow*1.6);}
`;
const VID = `
vec2 p=q.xy;
// 1. A constelação nasce na Esperança e se desenha até o Medo.
float draw=e/.62;float fd=1.-ease2((e-1.05)/.6);vec3 c1=vec3(0.);float hs=ease2((e-.5)/.5)*7.;
for(int i=0;i<7;i++){float fi=float(i);vec2 A=node(fi),B=node(fi+1.);float s;float d=seg2(p,A,B,s);float g=sat(draw*7.-fi);if(g<=0.)break;float on=smoothstep(g+.02,g-.02,s);
c1+=vec3(.40,.58,1.)*(exp(-d*d*900.)*.9+exp(-d*13.)*.16)*on*fd;
float w=fi+s;float back=hs-w;float tr=step(0.,back)*exp(-back*1.15);c1+=(vec3(.85,.92,1.)*exp(-d*d*170.)*1.9+vec3(.16,.3,1.)*exp(-d*5.5)*.8)*tr*step(.001,hs)*(1.-ease2((e-1.)/.35));}
for(int i=0;i<7;i++){float fi=float(i);float g=sat(draw*7.-fi+.2);vec2 z=p-node(fi);if(dot(z,z)<2.)c1+=vec3(.75,.86,1.)*star(z,.42*(.7+.6*h(vec3(fi,8.,2.))))*g*fd*(.8+.2*sin(t*9.+fi*2.));}
// 2. A estrela percorre a linha e acerta.
if(e>.5&&e<1.08){float i=min(floor(hs),6.);vec2 H=mix(node(i),node(i+1.),hs-i);vec2 z=p-H;c1+=vec3(.9,.95,1.)*star(z,1.25+.25*sin(t*40.));}
col+=c1;
// 3. O Medo vira galáxia, gira, recolhe e explode numa supernova pequena.
col+=disk(p);float r=length(p);
float f1=bump(e-1.,.05,4.2),f2=bump(e-3.13,.05,3.);
col+=vec3(.8,.9,1.)*(star(p,2.6)*f1*1.2+exp(-r*1.6)*f1*1.4);
float an=atan(p.y,p.x);float ray=pow(n(vec3(cos(an)*7.,sin(an)*7.,2.)),4.)*3.+pow(n(vec3(cos(an)*19.,sin(an)*19.,5.)),5.)*2.;
col+=vec3(.7,.82,1.)*(star(p,3.6)*f2*1.5+exp(-r*1.3)*f2*1.7+ray*exp(-r*.75)*f2*1.2);
for(int i=0;i<2;i++){float k=e-(i==0?1.:3.15);if(k<=0.)continue;float R=(i==0?2.6:4.6)*(1.-exp(-k*2.6));float w=.05+k*.13;float z=(r-R)/w;float ff=exp(-k*2.7);vec3 rb=vec3(exp(-(z-.7)*(z-.7)),exp(-z*z),exp(-(z+.7)*(z+.7)));col+=mix(vec3(.35,.6,1.),vec3(1.),.4)*rb*ff*(i==0?.55:.95);}
`;

/* ---------------------------------------------- Elixir de Seivarina ------- */
const ELI_OWN = `
float ts;vec3 V;
// Do gargalo da Esperança até o alto do dado de Medo, num arco para cima da tela.
vec3 arc(float s){return vec3(mix(-D+.62,0.,s),0.,.75)+V*(mix(.55,.80,s)+4.*s*(1.-s)*min(1.5,.26*D));}
float sapMap(vec3 p){float L=D-.62;float hd=ease2((e-.38)/.62)*1.02,tl=pow(sat((e-2.05)/.55),1.4)*1.05;float s=(p.x+L)/L;if(e<.38||tl>=1.)return 9.;float sc=clamp(s,tl,hd);vec3 c=arc(sc);
float thin=ease2((e-1.95)/.5);float ra=.185+.045*sin(sc*L*5.-ts*17.)+.025*sin(sc*L*11.-ts*24.)+.17*exp(-pow((sc-hd)*L*1.1,2.))*(1.-ease2((e-.95)/.2));ra*=1.-thin*(.55+.45*sin(sc*L*3.4-ts*7.));ra*=smoothstep(0.,.09,sc-tl+.05);
float bend=.05*sin(sc*L*2.3-ts*6.)*sc*(1.-sc)*4.;float slope=length(vec2(1.,(.25+4.*(1.-2.*sc)*min(1.5,.26*D))/L));vec3 z=p-c-vec3(0.,0.,bend);z.x/=slope;
float d=(length(z)-ra)*.78;
// Coroa que se forma onde o jorro entra
float on=ease2((e-.95)/.12)*(1.-ease2((e-2.12)/.22));if(on>0.){vec3 q=p-arc(1.);float h1=dot(q,V);vec3 l=q-V*h1;float an=atan(l.z,l.x);float r=length(l);float rr=.30+.05*sin(an*5.+ts*9.)+.18*sat(h1*2.);float cr=max(abs(r-rr)-.045,abs(h1-.06)-.13-.05*sin(an*6.-ts*13.));d=smin(d,mix(1.,cr*.7,on),.12);}
return d;}
vec3 sapN(vec3 p){vec2 k=vec2(1.,-1.)*.012;return normalize(k.xyy*sapMap(p+k.xyy)+k.yyx*sapMap(p+k.yyx)+k.yxy*sapMap(p+k.yxy)+k.xxx*sapMap(p+k.xxx));}
// Bolha de sabão dourada
vec4 bubble(vec2 z,float r){float d=length(z)/r;if(d>1.)return vec4(0.);float rim=pow(d,5.);float nz=sqrt(1.-d*d);vec3 film=mix(vec3(1.,.62,.16),rainbow(d*1.3+z.y/r*.35+t*.15),.45);vec3 c=film*rim*.85+vec3(1.,.55,.10)*.05;
c+=vec3(2.2)*smoothstep(.20,.05,length(z/r-vec2(-.42,.44)))+vec3(.9,.8,.6)*smoothstep(.13,.02,length(z/r-vec2(.44,-.46)));return vec4(c,.10+.35*rim)*smoothstep(1.,.93,d);}
`;
const ELI = `
ts=t;V=uUp-vec3(1.,0.,0.)*uUp.x;V=length(V.xy)<.35?vec3(0.,0.,1.):normalize(V);vec2 U2=normalize(uUp.xy),R2=vec2(U2.y,-U2.x);
{vec2 z=q.xy-vec2(-D,0.);float g=ease2(e/.35)*(1.-ease2((e-2.1)/.5));col+=vec3(1.,.42,.04)*exp(-length(z)*1.9)*g*.45;}
float base=length(vQ-uCam);float tt=max(0.,base-1.2);bool hit=false;vec3 p;
if(e>.38&&e<2.7){for(int i=0;i<60;i++){p=uCam+rd*tt;float d=sapMap(p);if(d<.004){hit=true;break;}tt+=max(d*.8,.006);if(tt>base+4.)break;}}
if(hit){vec3 N=sapN(p);if(dot(N,rd)>0.)N=-N;vec3 r2=refract(rd,N,1./1.45);float th=0.;for(int i=1;i<=7;i++)th+=smoothstep(.01,-.02,sapMap(p+r2*float(i)*.07))*.07;
float m=fbm2(p*2.6+vec3(-ts*2.,0.,0.));float v=pow(1.-abs(2.*n(p*3.6+vec3(-ts*4.,0.,m*2.))-1.),6.);vec3 amber=mix(vec3(1.,.34,.010),vec3(.45,.06,.0),sat(th*1.5+.05));
float li=.22+1.2*sat(dot(normalize(drcM*N),normalize(vec3(-.5,.75,-.45))));float sss=pow(1.-sat(-dot(rd,N)),1.6);vec3 c=amber*(.42+.95*m)*li*1.5+vec3(1.,.42,.02)*(v*.45+sss*.38);
float F=fres(rd,N);a=sat(1.-exp(-th*5.2)+F*.8);col=c*a+envO(reflect(rd,N))*(F*1.5+.08);}
{float k=bump(e-1.,.06,5.);col+=vec3(1.,.55,.1)*exp(-length(q.xy-V.xy*.8)*1.6)*k*.45;}
// Bêbado: bolhas a cada soluço e estrelinhas tontas girando em cima dele
float dr=ease2((e-2.7)/.7);if(dr>0.){float hk=e-3.25;float cyc=floor(hk/2.3);
for(int j=0;j<2;j++){float cc=cyc-float(j);if(cc<0.)continue;float k=hk-cc*2.3;for(int i=0;i<6;i++){float fi=float(i);vec3 rr=h3(vec3(fi,cc,3.));float kk=k-rr.x*.35;if(kk<0.)continue;float life=1.5+rr.y*1.5;if(kk>life)continue;
vec2 bp=U2*(.85+kk*(.75+.45*rr.z))+R2*((rr.y-.5)*.7*(.4+kk)+.13*sin(kk*4.+fi*2.)+uEx);float r=(.07+.13*rr.z)*ease2(kk/.22)*(1.+.35*smoothstep(life-.12,life,kk));vec4 b=bubble(q.xy-bp,r);b*=smoothstep(life,life-.09,kk);col=col*(1.-b.a)+b.rgb;a=max(a,b.a);}}
for(int i=0;i<5;i++){float fi=float(i);float an=t*2.4+fi*1.2566;vec2 sp=U2*(1.28+.20*sin(an)+.05*sin(t*3.+fi))+R2*(.86*cos(an)+uEx*1.35);float fr=.55+.45*-sin(an);col+=mix(vec3(1.,.50,.06),vec3(1.,.74,.24),fr)*star(q.xy-sp,.23*(.65+.5*fr))*dr*(.35+.65*fr)*.62;}}
`;

/* ---------------------------------------------- Surto de Mana ------------- */
const MAN_OWN = `
${GLSL.draconisaLib}
float M;float hot;
float gooMap(vec3 p){float hg=dot(p,uW)+.80;float s=mix(1.,.15,M);float sp=mix(1.,1.75,ease2(M));vec3 lat=p-uW*(hg-.80);float an=atan(lat.y,lat.x);
float ir=1.+M*.24*(n(vec3(cos(an)*1.8,sin(an)*1.8,4.))-.5)*2.+M*.10*(n(vec3(cos(an)*3.4,sin(an)*3.4,t*.3))-.5);
vec3 z=lat/(sp*ir)+uW*(hg/s-.80);float d=mix(poly(z,mix(.05,.6,sat(M*2.2))),length(z)-.88,ease2(M*1.7));d*=mix(1.,.30,sat(M*1.5));
d+=(.05*sin(p.x*3.4+t*3.)*sin(p.y*3.9-t*2.4)+.05*(n(p*3.+vec3(t*1.4,0.,-t))-.5))*sat(M*3.)*(1.-M*.7);return max(d,-(hg+.02));}
vec3 gooN(vec3 p){vec2 k=vec2(1.,-1.)*.014;return normalize(k.xyy*gooMap(p+k.xyy)+k.yyx*gooMap(p+k.yyx)+k.yxy*gooMap(p+k.yxy)+k.xxx*gooMap(p+k.xxx));}
vec3 flame(float x){return vec3(1.7,.13,.004)*x+vec3(1.6,.55,.03)*x*x*1.2+vec3(1.5,1.2,.6)*pow(x,5.)*1.6;}
// Duas correntes trançadas, de fogo e de água, com profundidade (uma passa na frente da outra)
vec4 stream(vec2 p,float on,float hd){float x=p.x+D;float L=D-.55;if(x<.0||x>L+1.4)return vec4(0.);float env=smoothstep(.1,1.3,x)*mix(1.,.55,smoothstep(L-1.6,L,x));float hw=x+p.y*p.y*.9+(n(vec3(x*2.-t*6.,p.y*4.,t*3.))-.5)*1.1;float go=smoothstep(hd+.1,hd-1.5,hw)*smoothstep(L+.45,L-.45,x)*smoothstep(.45,1.5,x-p.y*p.y*.8)*on;if(go<.003)return vec4(0.);
float ph=x*1.75-t*11.;float A=.46*env;vec4 o=vec4(0.);float zf=cos(ph);
for(int j=0;j<2;j++){bool fire=(j==0)==(zf<0.);float sg=fire?1.:-1.;float yc=A*sin(ph)*sg;float dy=p.y-yc;vec4 l=vec4(0.);
if(fire){float w=fbm2(vec3(x*1.7-t*9.,p.y*3.2,t*1.6));float w2=n(vec3(x*4.5-t*15.,p.y*7.,t*2.));float d=abs(dy+(w-.5)*.55)/(.30+.12*w2);float ht=sat(1.12-d)*(.55+.75*w);ht=smoothstep(.06,.95,ht);l=vec4(flame(ht)*1.15,sat(ht*1.5));}
else{float w=n(vec3(x*2.2-t*10.,p.y*3.,t));float dd=(dy+(w-.5)*.20)/.25;float b=sat(1.-dd*dd);float a1=1.-abs(2.*n(vec3(x*3.2-t*12.,p.y*6.,t*1.5))-1.);float ca=pow(a1,5.);float nz=sqrt(b);
vec3 c=mix(vec3(.004,.09,.75),vec3(.02,.42,1.35),nz)+vec3(.5,.95,1.25)*ca*1.1;c+=vec3(1.5)*smoothstep(.10,.0,abs(dd+.45+.12*sin(x*7.-t*20.)))*b;c+=vec3(.55,.8,1.)*smoothstep(.72,1.,abs(dd))*step(abs(dd),1.)*.7;l=vec4(c*smoothstep(0.,.18,b),smoothstep(0.,.25,b)*.92);}
o.rgb=l.rgb+o.rgb*(1.-l.a);o.a=l.a+o.a*(1.-l.a);}
float cr=exp(-p.y*p.y*mix(70.,130.,.5+.5*sin(t*31.)))*env;o.rgb+=vec3(.9,.78,1.35)*cr*.95+vec3(.35,.22,1.)*exp(-abs(p.y)*4.2)*.30*env;return o*go;}
`;
const MAN = `
// Preparação: fogo e água giram em volta da Esperança e se juntam na frente dela
{vec2 z=q.xy-vec2(-D,0.);float r=length(z),an=atan(z.y,z.x);float g=ease2(e/.3)*(1.-ease2((e-.48)/.3));float R=mix(1.9,.95,ease2(e/.5));float w=(n(vec3(z*2.4,t*2.))-.5)*.35;float ring=exp(-pow((r-R+w)*5.5,2.));float sd=.5+.5*sin(an*2.-t*11.);
col+=(flame(sd)*.55+vec3(.02,.38,1.3)*(1.-sd)*1.1)*ring*g;}
float on=ease2((e-.5)/.12)*(1.-ease2((e-2.05)/.35));float hd=mix(0.,D+2.2,ease2((e-.5)/.55));
M=ease2((e-1.10)/1.75);hot=ease2((e-.98)/.25)*(1.-ease2((e-2.2)/.8));float gone=ease2((e-3.15)/1.1);
float seeG=smoothstep(1.02,1.22,e);
// Olho: esfera exata; massa: sólido que escorre
if(e>1.0&&abs(q.x)<4.2&&abs(q.y)<3.6){vec3 Ec=vec3(uEx,0.,0.)+uW*uEz;vec3 oc=uCam-Ec;float b=dot(oc,rd),c=dot(oc,oc)-.4356,hh=b*b-c;float te=hh>0.?-b-sqrt(hh):99.;
float base=length(vQ-uCam);float tt=max(base-1.,0.);{float tp=-.80+1.72*mix(1.,.15,M)+.16;tt=max(tt,(tp-dot(uCam,uW))/dot(rd,uW));}bool hit=false;vec3 p;if(gone<1.){for(int i=0;i<56;i++){p=uCam+rd*tt;float d=gooMap(p);if(d<.005){hit=true;break;}tt+=max(d*.7,.008);if(tt>base+6.)break;}}
vec3 ec=vec3(0.);float ea=0.;if(te<90.){vec3 nn=normalize(uCam+rd*te-Ec);ec=dragonEye(nn,rd,normalize(uCam-Ec),uUp);ea=smoothstep(0.,.03,hh);ec+=vec3(.9,.35,.05)*hot*pow(1.-sat(-dot(nn,rd)),2.)*.5;}
// sombra do olho na mesa
{float ty=(-.80-dot(uCam,uW))/dot(rd,uW);vec3 f=uCam+rd*ty-vec3(uEx,0.,0.);f-=uW*dot(f,uW);float hE=uEz+.14;float sh=smoothstep(1.05+hE*.5,.25,length(f-vec3(.10,-.10,0.)*(1.+hE*2.)))*.62/(1.+hE*1.6);a=sh*smoothstep(1.6,2.4,e);}
vec4 g=vec4(0.);if(hit){vec3 N=gooN(p);if(dot(N,rd)>0.)N=-N;float th=0.;vec3 r2=refract(rd,N,1./1.35);for(int i=1;i<=8;i++)th+=smoothstep(.02,-.035,gooMap(p+r2*(float(i)*.085-.03)))*.085;if(te<90.)th=min(th,max(te-tt,0.));
float hx=exp(-max(p.x+.95,0.)*mix(2.6,1.1,M))*hot;float m=fbm2(p*2.4+vec3(-t*.8,t*.3,t*.4));
vec3 cg=mix(vec3(.01,.46,.09),vec3(.0,.09,.025),sat(th*1.35))*(.55+.9*m);cg+=vec3(.18,1.,.22)*pow(1.-sat(-dot(N,rd)),1.7)*.55;cg=mix(cg,flame(.35+.6*m)*.95+vec3(.05,.35,.0),sat(hx*1.15));
cg+=vec3(.35,1.,.35)*flakes(p,rd,14.,.12).a*.6*(1.-M);
float F=fres(rd,N);float al=sat(1.-exp(-th*mix(7.,9.,M))+F)*seeG*(1.-gone);g=vec4(cg*al+envO(reflect(rd,N))*(F*1.1+.05)*seeG*(1.-gone),al);}
if(te<90.&&(!hit||te<tt+4.)){float ev=ea*smoothstep(1.05,1.3,e);if(hit&&tt<te-.01){col+=(ec*ev)*(1.-g.a)+g.rgb;a=max(a*(1.-ev),0.);a=g.a+(ev+a*(1.-ev))*(1.-g.a);}else{vec3 bk=g.rgb;col=ec*ev+bk*(1.-ev)+col*(1.-ev);a=ev+max(a,g.a)*(1.-ev);}}
else{col=g.rgb+col*(1.-g.a);a=g.a+a*(1.-g.a);}}
// Vapor onde os dois elementos bateram
{float k=e-1.35;if(k>0.&&k<2.9){vec2 z=q.xy-vec2(-.2,.0);z.y-=k*.55;float f=fbm3(vec3(z*1.25-vec2(0.,k*.9),k*.5));float s=smoothstep(.50,.92,f)*exp(-dot(z,z)*.42/(1.+k*.5))*ease2(k/.5)*(1.-ease2((k-1.4)/1.5));col=col*(1.-s*.45)+vec3(.62,.72,.80)*s*.42;a=max(a,s*.5);}}
vec4 s=stream(q.xy,on,hd);col=col*(1.-s.a)+s.rgb;a=max(a,s.a);
// Respingo no impacto
{vec2 z=q.xy-vec2(-.72,0.);float r=length(z),an=atan(z.y,z.x);float w=n(vec3(cos(an)*5.,sin(an)*5.,t*7.));float k=on*ease2((e-.95)/.08);col+=(vec3(1.,.72,.45)*exp(-r*2.6)*1.5+mix(vec3(1.5,.35,.03),vec3(.05,.5,1.5),smoothstep(-.4,.4,z.y))*pow(w,2.5)*exp(-r*1.35)*2.6)*k;
float f=bump(e-1.,.05,5.);col+=vec3(1.,.9,.95)*star(z,2.2)*f;}
`;

/* ---------------------------------------------- Corte de Vento ------------ */
const VEN_OWN = `
float cres(vec2 p,float R,float w,out float ed){float d1=length(p+vec2(R,0.))-R,d2=length(p+vec2(R+w,0.))-(R*1.035);ed=-d1;return max(d1,-d2);}
vec3 slash(vec2 p,float an,float off,float k,float L){float c=cos(an),s=sin(an);vec2 z=vec2(c*p.x+s*p.y,-s*p.x+c*p.y-off);z.y+=z.x*z.x*.035;float hd=mix(-L,L*1.15,1.-pow(1.-sat(k/.10),3.));float taper=sat(1.-abs(z.x)/L);float w=.055*taper*exp(-max(k-.05,0.)*7.)+.002;
float on=step(z.x,hd)*step(0.,k)*exp(-max(k-.1,0.)*6.)*smoothstep(0.,.15,taper);return (vec3(1.5,1.5,1.6)*smoothstep(w,w*.35,abs(z.y))*1.6+vec3(1.2,.015,.04)*exp(-abs(z.y)*9.)*.75*taper)*on;}
`;
const VEN = `
// Preparação: o vento se enrola na Esperança
{vec2 z=q.xy-vec2(-D,0.);float r=length(z),an=atan(z.y,z.x);float g=ease2(e/.25)*(1.-ease2((e-.52)/.22));for(int i=0;i<4;i++){float fi=float(i);float R=mix(3.1-fi*.35,.9+fi*.16,ease2(e/.6));float run=sat((fract((an+t*(10.-fi*1.4))/6.28318+fi*.29)-.42)/.58);float w=.006+.085*run*run;float d=abs(r-R*(1.+(1.-run)*.55));
col+=(i==2?vec3(1.1,.02,.04):vec3(.72,.84,1.))*smoothstep(w,w*.15,d)*run*1.3*smoothstep(1.,.94,run)*g*1.1;}}
// Lâmina em meia-lua que atravessa a mesa
{float k=(e-.52)/.42;if(k>0.&&k<1.6){float x=mix(-D+.4,2.2,k);vec2 z=q.xy-vec2(x,0.);float fd=ease2(k/.12)*(1.-ease2((k-.95)/.6));float ed;float d=cres(z,1.75,.55,ed);float yy=sat(1.-abs(z.y)/1.9);float body=smoothstep(.02,-.05,d)*yy;
col+=(vec3(1.5,1.55,1.65)*smoothstep(.13,.0,abs(ed))*1.9*yy+vec3(.45,.55,.72)*.42*smoothstep(.5,.0,ed)+vec3(1.2,.02,.05)*smoothstep(.10,.4,ed)*.7)*body*fd;col+=vec3(.9,.05,.08)*exp(-max(d,0.)*4.2)*.30*yy*fd;
float sx=z.x;float lines=pow(n(vec3(q.x*.45-t*9.,q.y*7.5,2.)),4.)*2.6;col+=mix(vec3(.75,.85,1.),vec3(1.,.04,.06),step(.62,n(vec3(q.y*3.1,4.,1.))))*lines*smoothstep(0.,-.4,sx)*exp(sx*.62)*yy*yy*fd*.9;}}
// Golpes rápidos, um respiro, e o corte que decide
col+=slash(q.xy,.95,.12,e-.86,2.5)+slash(q.xy,-.75,-.18,e-.95,2.6)+slash(q.xy,2.25,.05,e-1.04,2.4);
{float k=e-1.22;col+=slash(q.xy,0.,0.,k,5.2)*1.35;if(k>0.){float x=q.x;float f=exp(-k*3.4);col+=vec3(1.,.93,.93)*exp(-abs(q.y)*mix(6.,26.,sat(k*2.)))*exp(-x*x*.16)*f*.9;
// pressão do ar se abrindo para os lados
float yy=abs(q.y)-3.1*(1.-exp(-k*2.1));float ww=(n(vec3(q.x*1.6,k*2.,sign(q.y)))-.5)*.5;col+=vec3(.55,.66,.82)*exp(-pow((yy+ww*.5)*4.2,2.))*exp(-x*x*.11)*exp(-k*2.3)*.55;}}
// Rajadas que ainda passam, cada vez mais fracas
{float k=e-1.25;if(k>0.&&k<3.){for(int i=0;i<5;i++){float fi=float(i);float yc=(h(vec3(fi,2.,3.))-.5)*4.6;float cy=yc+.42*sin(q.x*.8+fi*2.+k*1.6);float run=fract((q.x+5.)/11.-k*(.75+.2*fi)+fi*.31);float w=.01+.055*run;
col+=(i==1||i==4?vec3(.95,.02,.045):vec3(.50,.60,.75))*smoothstep(w,w*.15,abs(q.y-cy))*run*run*smoothstep(1.,.96,run)*(1.-ease2((k-.8)/2.))*smoothstep(5.,2.5,abs(q.x))*.75;}}}
`;

/** Trechos reaproveitados pelos efeitos de Esperança e Medo. */
export const PARTS = {
  bubble: `// Bolha de sabão dourada
vec4 bubble(vec2 z,float r){float d=length(z)/r;if(d>1.)return vec4(0.);float rim=pow(d,5.);float nz=sqrt(1.-d*d);vec3 film=mix(vec3(1.,.62,.16),rainbow(d*1.3+z.y/r*.35+t*.15),.45);vec3 c=film*rim*.85+vec3(1.,.55,.10)*.05;
c+=vec3(2.2)*smoothstep(.20,.05,length(z/r-vec2(-.42,.44)))+vec3(.9,.8,.6)*smoothstep(.13,.02,length(z/r-vec2(.44,-.46)));return vec4(c,.10+.35*rim)*smoothstep(1.,.93,d);}
`,
  flame: `vec3 flame(float x){return vec3(1.7,.13,.004)*x+vec3(1.6,.55,.03)*x*x*1.2+vec3(1.5,1.2,.6)*pow(x,5.)*1.6;}
`,
};

export const FX_CODE = {
  vidente: wrap(VID_OWN, VID), elixir: wrap(ELI_OWN, ELI), mana: wrap(MAN_OWN, MAN), vento: wrap(VEN_OWN, VEN),
};

/* ---------------------------------------------- partículas ---------------- */
// Cada partícula é um quadrado esticado na direção em que se move.
const PART = {
  vidente: `vec3 at(float x){float k=x-(1.+aSeed.w*.62);vec3 b=aBase;if(k<0.)return b;float q0=fract(aSeed.x*7.31);float r0=.25+1.15*q0+1.25*q0*q0*q0*q0;float cl=1.-ease((x-2.75)/.40);float an=atan(b.y,b.x)+k*(2.6/(.35+r0*.55))*(1.+.6*ease((x-2.3)/.8));
vec3 o=vec3(cos(an)*r0,sin(an)*r0*.8,(aSeed.y-.5)*.5)*cl;vec3 p=mix(b,o,ease(k/.75));float z=x-3.14;if(z>0.){vec3 d=normalize(aSeed.xyz-.5);p=d*(1.2+3.4*fract(aSeed.x*13.7))*(1.-exp(-z*2.4))+vec3(0.,-.10,0.)*z*z;}return p;}
vec4 tint(float x){float k=x-(1.+aSeed.w*.62);float l=step(0.,k)*(1.-ease((x-3.5-aSeed.y*.7)/.8));float tw=.45+.55*sin(t*(5.+aSeed.x*11.)+aSeed.y*70.);float h1=fract(aSeed.x*41.7+aSeed.y*17.3);vec3 c=mix(vec3(.25,.45,1.),vec3(.80,.90,1.),fract(h1*7.));c=mix(c,vec3(.95,.40,1.),step(.80,h1));c=mix(vec3(.25,1.,.45),c,ease(k/.6));float gx=ease(k/.7)*(1.-ease((x-2.9)/.3));float r0=fract(aSeed.x*7.31);return vec4(c*(1.1+2.4*step(.92,fract(aSeed.y*37.7+aSeed.x*5.3)))*mix(1.,.62*(1.15-r0*.75),gx),l*tw);}
float size(float x){return .012+.024*pow(fract(aSeed.y*37.7+aSeed.x*5.3),6.);}`,
  elixir: `vec3 at(float x){float k=mod(x-.98-aSeed.w*1.2,1.2);vec3 V=vec3(0.,uUp.y,0.);V=abs(uUp.y)<.35?vec3(0.,0.,1.):normalize(vec3(0.,uUp.y,uUp.z));vec3 v=vec3((aSeed.x-.5)*3.4,V.z>.9?(fract(aSeed.z*7.3)-.5)*3.4:0.,(aSeed.z-.3)*2.2)+V*(1.2+aSeed.y*2.2);vec3 p=vec3(0.,0.,.75)+V*.85+v*k-V*4.4*k*k;return p;}
vec4 tint(float x){float k=mod(x-.98-aSeed.w*1.2,1.2);float st=x-k;return vec4(vec3(1.,.42,.03)*1.1,step(.97,st)*step(st,2.35)*(1.-ease((k-.55)/.5)));}
float size(float x){return .026+.055*pow(aSeed.y,3.);}`,
  mana: `vec3 at(float x){float k=mod(x-.98-aSeed.w*1.05,1.05);float st=x-k;vec3 v=vec3(-.6-aSeed.x*2.6,(aSeed.y-.5)*6.5,.8+aSeed.z*2.6);vec3 p=vec3(-.75,0.,.45)+v*k*(1.-.25*k);if(aSeed.w<.5)p+=vec3(.25*sin(k*9.+aSeed.x*30.),k*k*.8,0.);else p-=uW*3.4*k*k;return p;}
vec4 tint(float x){float k=mod(x-.98-aSeed.w*1.05,1.05);float st=x-k;float l=step(.97,st)*step(st,2.15)*(1.-ease(k/.95));return vec4(aSeed.w<.5?vec3(1.8,.55,.08):vec3(.18,.75,1.7),l);}
float size(float x){return .018+.030*aSeed.z;}`,
  vento: `vec3 at(float x){float k=x-(1.22+aSeed.w*.12);if(k<0.)return vec3(aBase.x,0.,.5);float s=sign(aSeed.y-.5);float f=1.-exp(-k*2.4);return vec3(aBase.x+(.6+aSeed.x*3.2)*f+.12*sin(k*6.+aSeed.z*20.),s*(.1+abs(aSeed.y-.5)*5.2)*f+.10*cos(k*7.+aSeed.x*30.),.5+aSeed.z*1.2*f)-uW*.42*k*k;}
vec4 tint(float x){float k=x-(1.22+aSeed.w*.12);float l=step(0.,k)*(1.-ease((k-.5-aSeed.z)/.9));float tw=.4+.6*abs(sin(k*(9.+aSeed.x*14.)+aSeed.y*40.));vec3 c=aSeed.x<.42?vec3(1.3,.03,.06):(aSeed.x<.75?vec3(.25,1.,.42):vec3(1.,1.05,1.15));return vec4(c,l*tw);}
float size(float x){return .010+.026*pow(aSeed.z,4.);}`,
};
export const vsPart = (fx) => `attribute vec3 aBase;attribute vec2 aCorner;attribute vec4 aSeed;uniform float t,e,fR;uniform vec3 fx0,fx1,fx2,fo,uW,uUp;varying vec2 vC;varying vec4 vT;
float ease(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
${PART[fx]}
vec3 wp(vec3 p){return fo+(fx0*p.x+fx1*p.y+fx2*p.z)*fR;}
void main(){vec3 p=at(e),p0=at(e-.028);vec4 m=viewMatrix*vec4(wp(p),1.),m0=viewMatrix*vec4(wp(p0),1.);vT=tint(e);float s=size(e)*fR*step(.001,vT.a);vec2 v=(m.xy-m0.xy);float L=length(v);vec2 d=L>1e-6?v/L:vec2(1.,0.);float st=min(L*.75,s*7.);
m.xy+=d*aCorner.x*(s+st)+vec2(-d.y,d.x)*aCorner.y*s;vT.rgb*=mix(1.,.62,clamp(st/(s*4.),0.,1.));gl_Position=projectionMatrix*m;vC=aCorner;}`;
export const FS_PART = `varying vec2 vC;varying vec4 vT;void main(){float r=length(vC);if(r>1.||vT.a<=0.)discard;float k=exp(-r*r*5.)*1.5+pow(1.-r,3.)*.6;vec3 c=vT.rgb*k*vT.a;float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,clamp(pow(m,.4545)*.45,0.,1.));gl_FragColor=linearToOutputTexel(gl_FragColor);}`;

/* ---------------------------------------------- luz na mesa --------------- */
export const VS_GLOW = `varying vec2 vC;void main(){vC=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const FS_GLOW = `uniform vec3 col;varying vec2 vC;void main(){float r=length(vC);float k=exp(-r*r*3.6)*smoothstep(1.,.6,r);vec3 c=col*k;float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,clamp(pow(m,.4545)*.75,0.,1.));gl_FragColor=linearToOutputTexel(gl_FragColor);}`;
