// Efeitos de cada teste, com Esperança ou com Medo (cerca de 2 segundos).
//
// Mesmo espaço dos críticos, mas centrado no dado de Esperança e alinhado à tela:
//   X = direita   Y = para cima na tela   Z = para a câmera   (em raios do dado)
// e = segundos desde o início; uOff = deslocamento atual do dado; uDir = direção do dado de Medo.

import { wrap, PARTS } from "./crit-glsl.mjs";

const COMMON = `
// Distância até o dado neste ponto da tela (99 = o olhar não passa por ele).
float dieAt(vec3 q,vec3 rd){float a,b;vec3 m,k;return slab(toObj(q-uOff),toObj(rd),1.,a,b,m,k)?a:99.;}
// Onde um ponto do espaço aparece no plano do efeito.
vec2 pj(vec3 c){return (uCam+(c-uCam)*((vQ.z-uCam.z)/(c.z-uCam.z))).xy;}
float win(float x,float a,float b,float c,float d){return ease2((x-a)/(b-a))*(1.-ease2((x-c)/(d-c)));}
`;

/* ================================ Esperança ================================ */

// Uma constelação sai do dado, gira em volta dele e volta como estrela cadente.
const VID_H = [`
vec3 orb(float i){float ga=ease2((e-1.15)/.32);float a=-.6+e*4.4-i*.60*(1.-ga);float R=1.62*ease2(e/.38)*(1.+.13*(h(vec3(i,2.,7.))-.5)*2.*(1.-ga));vec3 p=vec3(cos(a),sin(a)*.46,sin(a)*-.89)*R;p.y+=(h(vec3(i,5.,1.))-.5)*.42*(1.-ga);
p.xy=mat2(.94,.34,-.34,.94)*p.xy;return mix(p,uOff,ease2((e-1.50)/.26));}
`, `
float dm=dieAt(q,rd);float onD=dm<90.?1.:0.;float life=win(e,0.,.12,1.72,1.80);
if(life>0.){vec3 pr=orb(0.);vec2 pp=pj(pr);
for(int i=0;i<7;i++){vec3 c=i==0?pr:orb(float(i));vec2 z=pj(c);float hid=1.-onD*smoothstep(.12,-.12,c.z);float sz=.62+.55*h(vec3(float(i),9.,3.));float lead=i==0?1.+1.2*ease2((e-1.15)/.3):1.-.85*ease2((e-1.2)/.3);
col+=vec3(.72,.85,1.)*star(q.xy-z,.62*sz*lead)*hid*life*(.82+.18*sin(t*17.+float(i)*2.));
if(i>0){float s;float d=seg2(q.xy,pp,z,s);float zz=mix(pr.z,c.z,s);float hh=1.-onD*smoothstep(.12,-.12,zz);col+=vec3(.36,.55,1.)*(exp(-d*d*1500.)*.85+exp(-d*15.)*.16)*hh*life*(1.-.6*ease2((e-1.15)/.3));}pr=c;pp=z;}
// Rastro da estrela cadente
for(int i=1;i<9;i++){float b=float(i)*.022;float ga=ease2((e-1.15)/.3);if(ga<=0.)break;float a=-.6+(e-b)*4.4;vec3 c=vec3(cos(a),sin(a)*.46,sin(a)*-.89)*1.62;c.xy=mat2(.94,.34,-.34,.94)*c.xy;c=mix(c,uOff,ease2((e-b-1.50)/.26));vec2 z=q.xy-pj(c);float hid=1.-onD*smoothstep(.12,-.12,c.z);col+=vec3(.22,.42,1.)*exp(-dot(z,z)*(90.+float(i)*26.))*(1.-float(i)*.1)*ga*hid*life*.85;}}
float f=bump(e-1.74,.04,6.);vec2 z=q.xy-uOff.xy;float r=length(z);col+=vec3(.75,.87,1.)*(star(z,2.5)*f*1.1+exp(-r*1.7)*f*.9);
{float k=e-1.74;if(k>0.){float R=2.7*(1.-exp(-k*5.));float y=(r-R)/(.05+k*.2);col+=vec3(exp(-(y-.6)*(y-.6)),exp(-y*y),exp(-(y+.6)*(y+.6))*1.3)*vec3(.5,.7,1.)*exp(-k*6.5)*.8;}}
`];

// Um brinde: o dado salta, a seivarina transborda em coroa e sobem bolhas.
const ELI_H = [`${PARTS.bubble}
vec3 CT,AX,AU,AV;float K;
float crown(vec3 p){vec3 q=p-CT;float y=dot(q,AX);vec3 l=q-AX*y;float an=atan(dot(l,AV),dot(l,AU)),r=length(l);float H=max(0.,1.55*K*2.6-2.5*K*K*2.6)*.78;float ra=.34+.95*ease2(K/.9);float fing=.52+.30*cos(an*7.+1.)+.18*cos(an*4.-2.);float top=H*fing;
float w=ra*(.62+.50*sat(y/max(H,.05)));float th=.075*(1.-.55*ease2(K/.8));float d=max(abs(r-w)-th,max(y-top,-y-.10))*.62;
// pontas que engrossam e viram gotas
for(int i=0;i<7;i++){float a=(float(i)*6.28318-1.)/7.;float v0=1.65+.55*h(vec3(float(i),1.,4.));float yy=v0*K*1.35-2.35*K*K;float rr=.30+(.95+.35*h(vec3(float(i),8.,4.)))*K*1.15;vec3 c=CT+AX*yy+(AU*cos(a)+AV*sin(a))*rr;d=smin(d,length(p-c)-(.085+.045*h(vec3(float(i),3.,3.)))*(1.-ease2((K-.72)/.3)),.10);}
return d;}
`, `
K=e-.30;AX=normalize(vec3(0.,.86,.52));CT=uOff+AX*.72;AU=vec3(1.,0.,0.);AV=cross(AX,AU);float dm=dieAt(q,rd);
if(K>0.&&K<1.05){float tt=-1.2;bool hit=false;vec3 p;for(int i=0;i<52;i++){p=vQ+rd*tt;float d=crown(p);if(d<.004){hit=true;break;}tt+=max(d*.85,.008);if(tt>5.)break;}
if(hit&&tt<dm+.25){vec2 k=vec2(1.,-1.)*.012;vec3 N=normalize(k.xyy*crown(p+k.xyy)+k.yyx*crown(p+k.yyx)+k.yxy*crown(p+k.yxy)+k.xxx*crown(p+k.xxx));if(dot(N,rd)>0.)N=-N;vec3 r2=refract(rd,N,1./1.45);float th=0.;for(int i=1;i<=6;i++)th+=smoothstep(.01,-.02,crown(p+r2*float(i)*.05))*.05;
float m=fbm2(p*3.);vec3 amber=mix(vec3(1.,.36,.012),vec3(.48,.07,.0),sat(th*2.2));float li=.3+1.15*sat(dot(normalize(drcM*N),normalize(vec3(-.5,.75,-.45))));float ss=pow(1.-sat(-dot(rd,N)),1.6);float F=fres(rd,N);
a=sat(1.-exp(-th*9.)+F*.8+.25);col=(amber*(.45+.9*m)*li*1.6+vec3(1.,.46,.03)*ss*.6)*a+envO(reflect(rd,N))*(F*1.5+.10);}}
{vec2 z=q.xy-uOff.xy;float g=win(e,.18,.42,1.2,2.);col+=vec3(1.,.45,.05)*exp(-length(z)*1.7)*g*.30*(1.-a);float f=bump(e-.32,.05,7.);col+=vec3(1.,.66,.2)*exp(-length(z-vec2(0.,.75))*2.4)*f*.8;}
for(int i=0;i<10;i++){float fi=float(i);vec3 rr=h3(vec3(fi,3.,8.));float k=e-.42-rr.x*.55;if(k<0.)continue;float life=.75+rr.y*.5;if(k>life)continue;vec2 bp=uOff.xy*.5+vec2((rr.y-.5)*1.5*(.6+k*.7)+.09*sin(k*7.+fi*2.),.62+k*(1.5+.7*rr.z));float r=(.05+.13*rr.z)*ease2(k/.14)*(1.+.3*smoothstep(life-.08,life,k));vec4 b=bubble(q.xy-bp,r)*smoothstep(life,life-.05,k);col=col*(1.-b.a)+b.rgb;a=max(a,b.a);}
`];

// Fogo e água correm em anel, se fundem e soltam uma onda de mana na mesa.
const MAN_H = [`${PARTS.flame}`, `
float dm=dieAt(q,rd);vec3 nn=normalize(vec3(.16,-.62,.77));float sp=ease2(e/.35);float fu=ease2((e-.92)/.30);float R0=mix(.55,1.55,sp)*mix(1.,.72,fu);
float tp=(dot(uOff,nn)-dot(vQ,nn))/dot(rd,nn);vec3 c=vQ+rd*tp-uOff;float vis=tp>dm+.05?0.:1.;vec3 bx=normalize(cross(nn,vec3(0.,1.,0.))),by=cross(nn,bx);float an=atan(dot(c,by),dot(c,bx)),r=length(c);
float on=win(e,.0,.15,1.14,1.26);float spin=e*7.5+fu*e*3.;
if(on>0.&&vis>0.){for(int j=0;j<2;j++){float run=fract((an-spin)/6.28318+float(j)*.5);float tail=smoothstep(.36,1.,run)*smoothstep(1.,.985,run)+.35*fu;vec3 cs=vec3(cos(an)*2.3,sin(an)*2.3,0.);
if(j==0){float w=fbm2(cs*1.6+vec3(r*3.-t*2.,0.,t*3.5));float d=abs(r-R0-(w-.42)*.55*tail)/(.05+.24*tail);float ht=smoothstep(.05,.95,sat(1.15-d)*(.5+.8*w))*tail;vec3 l=flame(ht)*1.25;float al=sat(ht*1.5);col=col*(1.-al*.8)+l;a=max(a,al*.9);}
else{float w=n(cs*2.+vec3(0.,0.,t*2.));float d=(r-R0-(w-.5)*.16)/(.04+.17*tail);float b=sat(1.-d*d)*step(.02,tail);float a1=1.-abs(2.*n(cs*3.4+vec3(r*5.,0.,t*3.))-1.);vec3 l=mix(vec3(.004,.10,.80),vec3(.02,.45,1.4),sqrt(b))+vec3(.5,.95,1.25)*pow(a1,5.)*1.1+vec3(1.5)*smoothstep(.12,.0,abs(d+.42))*b+vec3(.5,.8,1.)*smoothstep(.7,1.,abs(d))*step(abs(d),1.)*.7;float al=smoothstep(0.,.25,b)*smoothstep(0.,.18,tail);col=col*(1.-al*.9)+l*al;a=max(a,al*.9);}}
// a trilha lilás que os dois deixam
col+=vec3(.42,.22,1.3)*exp(-abs(r-R0)*9.)*(.10+.75*fu)*on;}
// Fusão e onda na mesa
float f=bump(e-1.18,.04,6.);vec2 z=q.xy-uOff.xy;col+=vec3(.80,.62,1.35)*(star(z,2.3)*f*1.0+exp(-length(z)*1.6)*f*.95);
{float k=e-1.18;if(k>0.){float tb=(-.78-dot(vQ,uW))/dot(rd,uW);vec3 g=vQ+rd*tb;g-=uW*dot(g,uW);float rg=length(g);float vt=dm<90.?0.:1.;float R=.9+3.6*(1.-exp(-k*3.1));float nz=(n(normalize(g+1e-4)*3.5+t)-.5)*.25;float y=rg-R-nz;float w=.08+k*.20;float fd=exp(-k*3.4);
vec3 gd=normalize(g+1e-4);float fl=fbm2(gd*3.2+vec3(0.,0.,rg*1.4-e*5.));float sd=smoothstep(-.4,.4,sin(atan(gd.y,gd.x)*2.+rg*1.6-e*3.));float ins=smoothstep(.02,-.10,y)*exp(y*1.15);float ht=smoothstep(.38,.85,fl)*ins;
col+=vt*fd*(vec3(.80,.62,1.45)*exp(-y*y/(w*w*.35))*1.25+vec3(.30,.20,1.)*exp(-abs(y)*5.)*.35+mix(flame(ht)*.75,vec3(.02,.35,1.3)*ht*1.3+vec3(.5,.9,1.2)*pow(ht,3.),sd)*1.5);}}
for(int i=0;i<12;i++){float fi=float(i);vec3 rr=h3(vec3(fi,6.,2.));float k=e-1.18-rr.x*.12;if(k<0.||k>.95)continue;float an2=fi*.5236+rr.y;vec2 p=uOff.xy+vec2(cos(an2),sin(an2))*(.8+1.9*rr.z*(1.-exp(-k*4.)))+vec2(0.,k*.45);col+=mix(vec3(.55,.35,1.3),i<6?vec3(1.5,.55,.10):vec3(.10,.70,1.6),.55)*star(q.xy-p,.26)*(1.-ease2(k/.95));}
`];

// Um redemoinho ergue o dado, golpes cortam o ar e as asas de fada se abrem.
const VEN_H = [`
vec3 cut(vec2 p,float an,float off,float k,float L){float c=cos(an),s=sin(an);vec2 z=vec2(c*p.x+s*p.y,-s*p.x+c*p.y-off);z.y+=z.x*z.x*.10;float hd=mix(-L,L*1.15,1.-pow(1.-sat(k/.11),3.));float tp=sat(1.-abs(z.x)/L);float w=.042*tp*exp(-max(k-.05,0.)*8.)+.002;float on=step(z.x,hd)*step(0.,k)*exp(-max(k-.08,0.)*7.)*smoothstep(0.,.15,tp);return (vec3(1.45,1.5,1.6)*smoothstep(w,w*.35,abs(z.y))*1.4+vec3(1.1,.02,.05)*exp(-abs(z.y)*10.)*.6*tp)*on;}
// Asa de fada: x ao longo da asa (0 = raiz, 1 = ponta)
vec4 wing(vec2 p,float an,float L,float wd){float c=cos(an),s=sin(an);vec2 z=vec2(c*p.x+s*p.y,-s*p.x+c*p.y)/L;if(z.x<0.||z.x>1.04)return vec4(0.);float x=z.x;float up=wd*pow(sin(3.14159*pow(sat(x),.62)),.75)*(1.+.18*x),lo=-wd*.62*pow(sin(3.14159*pow(sat(x),.80)),.8);float d=min(up-z.y,z.y-lo);if(d<0.)return vec4(0.);
float f=(z.y-lo)/max(up-lo,.001);float v=1.;for(int i=0;i<5;i++){float g=.12+float(i)*.19;v=min(v,abs(f-g-(x-.5)*.05*float(i-2))*(up-lo));}float cr=abs(fract(x*7.+f*1.6)-.5)/7.;float vein=smoothstep(.012,.002,v)+smoothstep(.006,.001,cr)*.35*smoothstep(.2,.6,x);float ed=smoothstep(.028,.0,d);
vec3 k=mix(vec3(1.25,.50,.07),vec3(1.05,.09,.03),smoothstep(.02,.62,x));k=mix(k,vec3(.75,.02,.05),smoothstep(.75,1.,x));float sh=.5+.5*sin(x*9.+f*5.-t*5.);return vec4(k*(.46+.24*sh)+vec3(1.4,.62,.18)*vein*.55+vec3(1.4,.36,.10)*ed*.9,.66+.3*vein+.4*ed);}
`, `
float dm=dieAt(q,rd);float onD=dm<90.?1.:0.;vec2 z=q.xy-uOff.xy*1.05;float r=length(z);
// Asas, por trás do dado
float op=ease2((e-.42)/.34);float wf=op*(1.-ease2((e-1.62)/.34));if(wf>0.){float fl=.13*sin(e*17.)*smoothstep(.7,.9,e);vec2 m=vec2(abs(z.x),z.y);float s1=mix(.25,1.,op);vec4 w1=wing(m-vec2(.32,-.06),-.42-fl*.7,1.55*s1,.27),w2=wing(m-vec2(.30,.06),.50+fl,2.15*s1,.30);
vec4 w=w1;w.rgb=mix(w1.rgb*w1.a,w2.rgb,w2.a);w.a=max(w1.a,w2.a);col=mix(w1.rgb*w1.a,w2.rgb,w2.a)*wf*(1.-onD);a=w.a*wf*(1.-onD)*.85;col+=vec3(1.1,.25,.05)*exp(-max(r-.9,0.)*2.2)*wf*(1.-onD)*.22;}
// Ciclone: fitas que sobem em espiral, na frente e atrás do dado
float g=win(e,0.,.18,1.15,1.75);if(g>0.)for(int i=0;i<6;i++){float fi=float(i);float hy=-.95+fi*.40+.25*sin(e*3.+fi);float R=(1.05+.16*fi)*mix(1.5,1.,ease2(e/.4));vec3 nn=normalize(vec3(.10*sin(fi*2.),.93,.36));float tp=(dot(uOff,nn)+hy*.9-dot(vQ,nn))/dot(rd,nn);if(abs(tp)>9.)continue;vec3 c=vQ+rd*tp-uOff-nn*hy*.9;float an=atan(c.x,c.z),rr=length(c);float vis=(tp>dm)?0.:1.;float run=sat((fract((an-e*(13.-fi*.7))/6.28318+fi*.37)-.30)/.70);float w=.010+.085*run*run;float d=abs(rr-R-(1.-run)*.12);
vec3 k=i==2||i==5?vec3(1.1,.03,.06):(i==3?vec3(.30,.60,1.1):vec3(.62,.72,.86));col+=k*smoothstep(w,w*.15,d)*run*smoothstep(1.,.95,run)*vis*g*1.15;}
// Poeira empurrada na mesa
{float tb=(-.78-dot(vQ,uW))/dot(rd,uW);vec3 gq=vQ+rd*tb;gq-=uW*dot(gq,uW);float rg=length(gq);float k=e-.12;float R=1.+2.4*(1.-exp(-max(k,0.)*2.6));float y=(rg-R)/(.18+max(k,0.)*.25);col+=vec3(.42,.48,.58)*exp(-y*y)*(.5+n(gq*4.+t))*step(0.,k)*exp(-max(k,0.)*2.6)*(1.-onD)*.55;}
col+=cut(z,.80,.10,e-.52,2.2)+cut(z,-.62,-.12,e-.68,2.3)+cut(z,2.35,.02,e-.84,2.1);
`];

/* ================================== Medo =================================== */

// A pupila da Draconisa se abre sobre o dado como uma lua negra; as estrelas se apagam.
const VID_F = [``, `
vec2 z=q.xy-uOff.xy;float r=length(z),an=atan(z.y,z.x);float op=ease2((e-.10)/.42)*(1.-ease2((e-1.48)/.36));float full=ease2((e-.40)/.2)*(1.-ease2((e-1.42)/.2));float on=win(e,.05,.14,1.78,1.86);
// penumbra em volta
a=.50*win(e,.1,.6,1.4,2.)*smoothstep(3.4,.7,r);
// estrelas que se apagam uma a uma
for(int i=0;i<11;i++){float fi=float(i);vec3 rr=h3(vec3(fi,4.,9.));float ta=.30+fi*.075;float al=ease2((e-.02)/.12)*step(e,ta);float an2=fi*2.4+rr.x;vec2 p=vec2(cos(an2),sin(an2)*.86)*(1.35+1.05*rr.y);float d=length(q.xy-p);col+=vec3(.70,.84,1.)*star(q.xy-p,.40*(.6+.7*rr.z))*al;float k=e-ta;if(k>0.&&k<.25){col+=vec3(.15,.9,.35)*exp(-pow((d-.05-k*1.2)*16.,2.))*(1.-k*4.)*.7;a=max(a,.8*exp(-d*d*60.)*(1.-k*4.));}}
// pupila: fenda que se dilata até virar disco
float R=1.10;float wx=max(R*op,.0015);float ly=1.-z.y*z.y/(R*R);float lens=ly>0.?abs(z.x)-wx*sqrt(ly):r-R*.6;float ins=smoothstep(.014,-.014,lens)*step(0.,ly)*on;
// íris em chamas ao redor
float dout=max(lens,0.);float fib=pow(n(vec3(cos(an)*7.,sin(an)*7.,r*1.6-t*1.4)),2.)*1.5+pow(n(vec3(cos(an)*19.,sin(an)*19.,r*2.-t*2.)),3.)*1.6;vec3 cor=mix(vec3(.55,1.,.14),vec3(.02,.62,.16),smoothstep(0.,.55,dout));
float gl=exp(-dout*mix(9.,3.6,full))*(.25+fib*full)+exp(-dout*26.)*.9;col=col*(1.-ins)+cor*gl*on*(1.-ins)*(.45+.95*full);a=max(a,ins*.985);
// anel de diamante, um lampejo antes de fechar
{float k=e-1.40;vec2 dp=vec2(.72,.80)*R*.92;col+=vec3(.70,1.,.55)*star(z-dp,1.05)*bump(k,.06,8.)*.9;}
`];

// O verde do Medo se arrasta até o dado e azeda a seiva.
const ELI_F = [`
float strand(vec2 p,float i,float L,out float s){vec2 dv=uDir,nv=vec2(-dv.y,dv.x);float x=dot(p,dv);s=1.-(x-.50)/L;float mid=sat(s)*sat(1.-s)*4.;float y=dot(p,nv)-(i-1.)*mix(.10,.34,sat(s))-(i-1.)*mid*.38-((n(vec3(x*.85-t*.9,i*5.,1.))-.5)*1.1+(n(vec3(x*2.6-t*2.,i*7.,3.))-.5)*.28)*mid;return y;}
`, `
float dm=dieAt(q,rd);float onD=dm<90.?1.:0.;vec2 z=q.xy;float L=clamp(D-1.30,1.4,9.);
float hd=ease2((e-.02)/.34)*1.10,tl=ease2((e-.62)/.46)*1.12;
// Fios grossos de veneno, com brilho de líquido
for(int i=0;i<3;i++){float fi=float(i);float s;float y=strand(z,fi,L,s);if(s<-.02||s>1.02)continue;float hh=hd-.09*fi;float w=(.050+.085*n(vec3(s*L*2.2-t*3.2,fi*3.,2.)))*(1.+.7*exp(-pow((s-hh)*L*1.6,2.)))*smoothstep(tl-.02,tl+.30,s+.02);float on=smoothstep(hh+.015,hh-.03,s)*step(tl,s+.02)*(1.-onD);float d=abs(y);float b=smoothstep(w,w*.72,d)*on*step(.006,w);float nz=sqrt(max(0.,1.-d*d/(w*w+1e-5)));
vec3 lq=mix(vec3(.002,.014,.005),vec3(.012,.17,.022),nz*nz)*(.4+1.3*n(vec3(s*L*3.-t*4.,y*9.,fi)))+vec3(.75,1.,.55)*smoothstep(.30,.0,abs(y/w-.42))*(.35+.65*n(vec3(s*L*4.-t*3.,1.,fi)))*.62+vec3(.12,.80,.10)*pow(1.-nz,2.5)*.42;
col=col*(1.-b)+lq*b;a=max(a,b*.96);col+=vec3(.02,.42,.06)*exp(-max(d-w,0.)*13.)*on*smoothstep(.0,.05,w)*.13;}
// bolhas de veneno que estouram e vapor
for(int i=0;i<9;i++){float fi=float(i);vec3 rr=h3(vec3(fi,7.,5.));float k=e-.55-rr.x*.75;if(k<0.||k>.62)continue;vec2 p=vec2((rr.y-.5)*1.7,(rr.z-.35)*1.0+k*.55);float R=(.07+.12*rr.z)*ease2(k/.35);float pop=smoothstep(.44,.47,k);float d=length(z-p);float rim=smoothstep(R,R*.80,d)*smoothstep(R*.55,R*.95,d);
col+=(vec3(.18,.95,.12)*rim*.9+vec3(.9,1.,.7)*smoothstep(R*.28,0.,length(z-p-vec2(-.35,.38)*R))*.9)*(1.-pop);a=max(a,smoothstep(R,R*.9,d)*.28*(1.-pop));float rk=(k-.45)*2.2;col+=vec3(.30,1.,.20)*exp(-pow((d-R-rk*.5)*18.,2.))*pop*(1.-smoothstep(.45,.62,k))*.9;}
{float k=win(e,.5,.95,1.5,2.15);float ky=e-.5;float f=fbm3(vec3(z.x*1.4+.35*sin(z.y*1.8+t),z.y*1.1-ky*1.9,t*.45));float env=exp(-pow(z.x/(.60+.38*max(z.y+.2,0.)),2.))*smoothstep(-.3,.6,z.y)*(1.-smoothstep(.2+ky*1.6,1.1+ky*2.4,z.y));float sm=smoothstep(.30,.66,f)*env*k;col=col*(1.-sm*.7)+mix(vec3(.008,.060,.016),vec3(.07,.40,.07),f)*sm*.8;a=a+(1.-a)*sm*.72;}
`];

// O fogo vira fumaça e a água evapora: o halo do dado é sugado e some.
const MAN_F = [`${PARTS.flame}`, `
float dm=dieAt(q,rd);float onD=dm<90.?1.:0.;vec2 z=q.xy-uOff.xy;float r=length(z),an=atan(z.y,z.x);vec3 cs=vec3(cos(an),sin(an),0.);
// Halo de fogo e água que luta e é sugado para dentro
{float on=win(e,0.,.12,.42,.58);float R=mix(1.42,.95,ease2((e-.26)/.32));float w=fbm2(cs*3.4+vec3(r*2.-t*2.4,0.,t*3.));float sd=smoothstep(-.35,.35,sin(an*1.+t*3.));float d=abs(r-R-(w-.45)*.6)/.30;float ht=smoothstep(.1,.95,sat(1.1-d)*(.5+.8*w));col+=(flame(ht)*sd+(vec3(.01,.25,1.2)*ht+vec3(.4,.85,1.2)*pow(ht,3.))*(1.-sd))*on*.9*(1.-onD*.6);}
// Escuridão que se fecha sobre o dado
{float k=ease2((e-.14)/.42);float nz=fbm2(cs*2.2+vec3(r*1.4+t*2.5,0.,t));float R=mix(3.7,.80,k)+(nz-.5)*1.1;float s=smoothstep(R-.25,R+.75,r)*smoothstep(3.9,1.5,r)*win(e,.12,.34,.60,1.05);a=max(a,s*.80);col*=1.-s*.85;}
// Baforada de fumaça quando apaga
{float k=e-.56;if(k>0.){float R=.7+1.5*(1.-exp(-k*3.6));float f=fbm3(vec3(z*1.9-z/(r+.1)*k*1.5,t*.8));float s=smoothstep(.36,.68,f)*exp(-pow((r-R)/(.34+k*.35),2.))*exp(-k*2.6)*smoothstep(0.,.08,k);col=col*(1.-s)+vec3(.075,.078,.088)*(.6+f)*s;a=a+(1.-a)*s*.85;}}
// Fumaça escura do lado do fogo, vapor claro do lado da água
{float k=win(e,.48,.80,1.45,2.2);float ky=e-.45;vec2 p=q.xy;float bend=.40*sin(p.y*1.3+t*.9)*sat(p.y*.7);for(int j=0;j<2;j++){float sg=j==0?-1.:1.;vec2 c=vec2(p.x-bend-sg*.36-sg*.22*max(p.y,0.),p.y);float f=fbm3(vec3(c.x*1.7+float(j)*9.,c.y*1.15-ky*2.6,t*.5));f=f*.78+.24*n(vec3(c.x*5.,c.y*3.8-ky*7.,t+float(j)));float wd=.42+.34*max(c.y+.3,0.);float env=exp(-c.x*c.x/(wd*wd))*smoothstep(-.5,.35,c.y)*(1.-smoothstep(.3+ky*1.9,1.3+ky*2.6,c.y));float s=smoothstep(.27,.60,f)*env*k;float lt=sat(.35+(f-n(vec3(c.x*5.-.6,c.y*3.8+.6-ky*7.,t+float(j)))*.24)*1.1);vec3 kc=j==0?mix(vec3(.010,.009,.011),vec3(.085,.075,.075),lt):mix(vec3(.13,.16,.20),vec3(.62,.70,.78),lt);float sa=s*(j==0?.92:.62);col=col*(1.-sa)+kc*sa;a=a+(1.-a)*sa;}}
// Últimas brasas que caem apagando
for(int i=0;i<10;i++){float fi=float(i);vec3 rr=h3(vec3(fi,2.,6.));float k=e-.55-rr.x*.35;if(k<0.||k>.9)continue;vec2 p=vec2((rr.y-.5)*1.6+(rr.y-.5)*k*1.4,.5+rr.z*.5+k*.9-1.9*k*k);float d=length(q.xy-p);vec3 kc=mix(vec3(1.6,.55,.08),vec3(.35,.03,.01),ease2(k/.6));col+=kc*exp(-d*d*700.)*(1.-ease2((k-.5)/.4))*1.3+kc*exp(-d*14.)*.12*(1.-ease2(k/.6));}
`];

// Três garras de sombra rasgam o vento.
const VEN_F = [``, `
vec2 d0=vec2(uEx,uEz);vec2 z=vec2(dot(q.xy,d0),dot(q.xy,vec2(-d0.y,d0.x)));float r=length(q.xy);
// O vento do dado, que é rasgado
{float g=win(e,0.,.14,.36,.80);float tear=ease2((e-.36)/.45);float an=atan(q.y,q.x);for(int i=0;i<6;i++){float fi=float(i);float run=sat((fract((an-t*(8.-fi*.8)+fi)/6.28318+fi*.31)-.45)/.55);float R=(1.08+.13*fi)*(1.+(1.-run)*.45)+tear*(.9+.5*n(vec3(an*2.,fi,1.)))*(1.+.3*fi)+(n(vec3(an*3.5,fi,t*2.))-.5)*tear*1.1;float w=.006+.060*run*run*(1.-tear*.6);col+=(i==2||i==5?vec3(1.05,.03,.05):vec3(.58,.68,.82))*smoothstep(w,w*.15,abs(r-R))*run*smoothstep(1.,.95,run)*g*(1.-tear*.5);}}
for(int i=0;i<3;i++){float fi=float(i)-1.;float k=e-.30-float(i)*.055;if(k<0.)continue;float L=2.65-.30*abs(fi);float hd=mix(-L,L,1.-pow(1.-sat(k/.15),2.6));float y=z.y-fi*.36-z.x*z.x*.10;float tp=sat(1.-abs(z.x)/L);float tail=smoothstep(hd-3.4,hd-.2,z.x);float w=.215*pow(tp,.75)*tail*exp(-max(k-.20,0.)*5.);float on=step(z.x,hd)*exp(-max(k-.24,0.)*4.5);float e1=abs(y)-w;float b=smoothstep(.012,-.012,e1)*step(.003,w)*on;
col=col*(1.-b)+vec3(.002,.010,.004)*b;a=max(a,b*.96);col+=(vec3(.10,1.,.26)*exp(-max(e1,0.)*30.)*1.05+vec3(.02,.40,.10)*exp(-max(e1,0.)*13.)*.22)*on*smoothstep(0.,.12,tp)*(1.-b);vec2 tq=vec2(z.x-hd,y);col+=vec3(.75,1.,.62)*exp(-length(tq)*15.)*(1.-smoothstep(.10,.17,k))*1.5;}
// Lascas de vidro e luz
for(int i=0;i<16;i++){float fi=float(i);vec3 rr=h3(vec3(fi,8.,3.));float k=e-.40-rr.x*.10;if(k<0.||k>.85)continue;vec2 p=d0*(-.3+(1.+2.6*rr.y)*(1.-exp(-k*3.4)))+vec2(-d0.y,d0.x)*((rr.z-.5)*2.6*(.35+k))-vec2(0.,.7*k*k);vec2 u=q.xy-p;float an=fi+k*(6.+rr.x*8.);u=vec2(cos(an)*u.x+sin(an)*u.y,-sin(an)*u.x+cos(an)*u.y);float s=.05+.06*rr.z;float dd=abs(u.x)*1.9+abs(u.y)*.75;float g=smoothstep(s,s*.6,dd)*(1.-ease2((k-.35)/.5));float tw=.35+.65*abs(sin(k*17.+fi));col+=mix(vec3(.55,.62,.72),vec3(.25,1.,.40),step(.55,rr.x))*g*tw*1.1;a=max(a,g*.5);}
{float f=bump(e-.40,.04,8.);col+=vec3(.20,1.,.35)*exp(-r*2.4)*f*.35;}
`];

const make = ([own, main]) => wrap(COMMON + own, main);
export const DUAL_CODE = {
  hope: { vidente: make(VID_H), elixir: make(ELI_H), mana: make(MAN_H), vento: make(VEN_H) },
  fear: { vidente: make(VID_F), elixir: make(ELI_F), mana: make(MAN_F), vento: make(VEN_F) },
};
