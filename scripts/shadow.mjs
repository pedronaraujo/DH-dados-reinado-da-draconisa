// 20 natural no d20 do Olhar da Draconisa: a sombra da Draconisa atravessa a mesa
// cuspindo fogo verde no tabuleiro.
//
// É uma camada WebGL2 própria por cima da tela do Foundry (não só da cena dos dados).
// Ela desce, passa rente (sombra grande e nítida) e sobe de novo. O sopro abre um rastro
// que se espalha, queima o mapa inteiro, apaga e deixa a mesa como estava.
// O fogo é uma simulação de fluido em baixa resolução (velocidade, pressão e calor), por
// isso rola e se enrola como fogo de verdade. O d20 fica visível: as chamas se abrem nele.
//
// Unidades: posições em alturas de tela, a partir do centro; tempo em segundos.

const FLIGHT = 4.2;              // segundos de voo
const DURATION = 7.6;            // até o fogo apagar e a mesa voltar ao normal
const BREATH = [0.70, 2.80];     // início e fim do sopro
const SAMPLES = 16;              // pontos do rastro onde o fogo pega
const JET = 0.34;                // comprimento do jorro
const SIM = 256, DYE = 512;      // linhas da grade de velocidade e da de calor
const STEP = 1 / 60;
let running = null;

const VS = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const HEAD = `precision highp float;varying vec2 v;uniform float A,t,dt;uniform vec2 dir,nor;uniform vec3 path[${SAMPLES}];uniform vec4 mouth;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+3.)*.3+n(p*4.3+7.)*.15;}
vec2 S(vec2 uv){return (uv-.5)*vec2(A,1.);}
// Há quanto tempo o fogo pegou neste ponto (negativo: ainda não chegou).
float age(vec2 s){float b=99.;for(int i=0;i<${SAMPLES};i++)b=min(b,path[i].z+max(length(s-path[i].xy)-.05,0.)/.46);return t-b-(fbm(s*3.4+5.)-.42)*1.15-(n(s*15.)-.5)*.16;}
// Jorro: x ao longo (0 = boca, 1 = chão), y = distância do eixo
vec2 jet(vec2 s){vec2 m=vec2(dot(s-mouth.xy,dir),dot(s-mouth.xy,nor));float x=m.x/${JET};float X=max(x,0.);return vec2(x,m.y-mouth.z*X*X*.12);}
vec2 hit(){return mouth.xy+dir*${JET}+nor*mouth.z*.12;}
`;
const PASS = {
  // velocidade: transporte + forças (empuxo, sopro, impacto, turbulência e realce dos redemoinhos)
  force: `uniform sampler2D V,T;uniform vec2 px;float cu(vec2 u){return texture2D(V,u+vec2(px.x,0.)).y-texture2D(V,u-vec2(px.x,0.)).y-texture2D(V,u+vec2(0.,px.y)).x+texture2D(V,u-vec2(0.,px.y)).x;}
void main(){vec2 u=v-dt*texture2D(V,v).xy/vec2(A,1.);vec2 w=texture2D(V,u).xy*exp(-dt*.9);vec2 s=S(v);float T0=texture2D(T,v).x;
float c=cu(v);vec2 g=vec2(abs(cu(v+vec2(px.x,0.)))-abs(cu(v-vec2(px.x,0.))),abs(cu(v+vec2(0.,px.y)))-abs(cu(v-vec2(0.,px.y))));g/=length(g)+1e-4;w+=dt*9.*vec2(g.y,-g.x)*c;
w.y+=dt*2.9*min(T0,1.);vec2 q=s*7.+vec2(0.,-t*1.6);float e=.06;w+=dt*T0*3.2*vec2(n(q+vec2(0.,e)+t)-n(q-vec2(0.,e)+t),-(n(q+vec2(e,0.)+t)-n(q-vec2(e,0.)+t)))/(2.*e)*.32;
if(mouth.w>0.){vec2 j=jet(s);float wd=.016+.055*max(j.x,0.);float k=smoothstep(-.05,.08,j.x)*smoothstep(1.15,.85,j.x)*exp(-j.y*j.y/(wd*wd))*mouth.w;w=mix(w,(dir+nor*mouth.z*.35)*2.6,min(1.,k*dt*26.));
vec2 i=s-hit();float r=length(i);float rg=n(i*26.-t*6.);w+=dt*(i/(r+.01))*(4.+16.*rg)*exp(-r*r/(.004+.010*rg))*mouth.w;}
float b=min(min(v.x,1.-v.x)*A,min(v.y,1.-v.y));w*=smoothstep(-.01,.03,b);gl_FragColor=vec4(clamp(w,-4.,4.),0.,1.);}`,
  div: `uniform sampler2D V,T;uniform vec2 px;void main(){float d=(texture2D(V,v+vec2(px.x,0.)).x-texture2D(V,v-vec2(px.x,0.)).x+texture2D(V,v+vec2(0.,px.y)).y-texture2D(V,v-vec2(0.,px.y)).y)*.5/px.y;gl_FragColor=vec4(d-min(texture2D(T,v).x,1.)*.45,0.,0.,1.);}`,
  jac: `uniform sampler2D P,B;uniform vec2 px;void main(){float p=texture2D(P,v+vec2(px.x,0.)).x+texture2D(P,v-vec2(px.x,0.)).x+texture2D(P,v+vec2(0.,px.y)).x+texture2D(P,v-vec2(0.,px.y)).x;gl_FragColor=vec4((p-px.y*px.y*texture2D(B,v).x)*.25,0.,0.,1.);}`,
  grad: `uniform sampler2D V,P;uniform vec2 px;void main(){vec2 g=vec2(texture2D(P,v+vec2(px.x,0.)).x-texture2D(P,v-vec2(px.x,0.)).x,texture2D(P,v+vec2(0.,px.y)).x-texture2D(P,v-vec2(0.,px.y)).x)*.5/px.y;gl_FragColor=vec4(texture2D(V,v).xy-g,0.,1.);}`,
  // calor (x) e fumaça (y): transporte, resfriamento e fontes
  heat: `uniform sampler2D V,T;void main(){vec2 u=v-dt*texture2D(V,v).xy/vec2(A,1.);vec4 c=texture2D(T,u);vec2 s=S(v);float T0=c.x;
T0=max(0.,T0-dt*(.62+2.3*T0));float sm=c.y*exp(-dt*.75)+dt*1.5*smoothstep(.40,.05,T0)*smoothstep(.0,.06,T0);
float ag=age(s);if(ag>0.){float k=(.62+.80*exp(-ag*1.4))*(1.-smoothstep(3.9,5.3,t+(n(s*6.)-.5)*.9));float z=n(s*19.+vec2(sin(t*1.3),-t*2.4))*.42+n(s*43.+vec2(t*2.,-t*4.))*.33+n(s*6.+vec2(-t*.5,t*.7))*.25;T0+=dt*k*10.*smoothstep(.50,.72,z);}
if(mouth.w>0.){vec2 j=jet(s);float wd=.010+.044*max(j.x,0.);float z=.55+.75*n(vec2(j.x*7.-t*16.,j.y*60.));float k=smoothstep(-.02,.05,j.x)*smoothstep(1.18,.55,j.x+(fbm(s*24.-t*7.)-.5)*.6)*exp(-pow(abs(j.y)/wd,2.)*1.3)*z;T0=max(T0,k*1.35*mouth.w);float r=length(s-hit());T0+=dt*12.*exp(-r*r/.0040)*mouth.w*(.4+n(s*30.-t*9.));}
gl_FragColor=vec4(min(T0,1.6),min(sm,1.),0.,1.);}`,
  final: `uniform sampler2D img,T,V;uniform vec2 px;uniform float k,asp;uniform vec3 die;
float alt,sc;
float body(vec2 p){p/=sc;vec2 q=p;q.y+=.035*sin(p.x*5.+t*6.)*smoothstep(.15,-.75,p.x);
float f=.80+.20*cos(t*5.2);float w=.045;float a=abs(q.y);float y=a<w?q.y:sign(q.y)*(w+(a-w)/f);q.x+=(1.-f)*.55*max(a-w,0.);
vec2 u=vec2(q.x/asp,y)+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;return texture2D(img,vec2(u.x,1.-u.y)).a;}
float soft(vec2 p,float r){float s=0.,g=h(gl_FragCoord.xy)*6.283;for(int i=0;i<20;i++){float fi=float(i)+.5;float a=fi*2.39996+g;s+=body(p+vec2(cos(a),sin(a))*r*sqrt(fi/20.));}return s/20.;}
vec2 tx(vec2 u){vec2 e=px*.75;return (texture2D(T,u).xy*2.+texture2D(T,u+vec2(e.x,e.y)).xy+texture2D(T,u+vec2(-e.x,e.y)).xy+texture2D(T,u+vec2(e.x,-e.y)).xy+texture2D(T,u-e).xy)/6.;}
vec2 crack(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);float r=h(i+o);vec2 q=o+vec2(r,h(i+o+17.))*.85-f;float d=dot(q,q);if(d<a){b=a;a=d;id=r;}else if(d<b)b=d;}return vec2(sqrt(b)-sqrt(a),id);}
void main(){vec2 s=S(v);
// ---- Sombra
float e=k;float go=e+.085*sin(6.28318*e);vec2 c=dir*mix(-1.,1.,go)*(A*.5+1.05)+nor*(.10*sin(k*3.1416)-.03);
alt=pow(abs(k-.5)*2.,1.5);sc=mix(1.06,.74,alt);vec2 q=s-c;vec2 p=vec2(dot(q,dir),dot(q,nor));
float fly=step(k,1.)*smoothstep(0.,.06,k)*smoothstep(1.,.92,k),near=(1.-min(alt,1.))*fly,dark=max(sin(clamp(k,0.,1.)*3.1416),0.)*fly;
float sh=fly>0.?soft(p,mix(.007,.040,alt)):0.;float a=sh*mix(.50,.90,near)*fly;a=max(a,dark*.20*smoothstep(.45,1.1,length(s*vec2(.85,1.1))));
vec3 col=vec3(.012,.010,.030)*a;col+=vec3(.26,.36,.40)*dark*exp(-dot(q,q)*.75)*(1.-sh)*.42;
float wake=smoothstep(.1,-.5,p.x)*smoothstep(-2.4,-.7,p.x)*exp(-p.y*p.y*2.2)*near;
col+=vec3(.55,.62,.66)*pow(n(vec2(p.x*1.4+t*7.,p.y*34.)),9.)*n(vec2(p.x*3.+t*9.,p.y*9.+4.))*wake*1.1;
// ---- Chão
float ds=1.;if(die.z>0.)ds=smoothstep(die.z*1.02,die.z*1.55,length(s-die.xy)+(n(s*12.+t*1.5)-.5)*.02);
float ag=t>.6?age(s):-1.;
if(ag>0.){float back=1.-smoothstep(5.8,7.2,t+(fbm(s*4.+9.)-.5)*.9);float ch=smoothstep(0.,.7,ag);float gr=fbm(s*17.);float dk=ch*back*(.80+.20*gr)*mix(.12,1.,ds);
col=col*(1.-dk*.75)+vec3(.010,.014,.011)*gr*dk*1.6;a=1.-(1.-a)*(1.-dk*.93);
// brasas nas frestas do carvão
vec2 vo=crack(s*21.+(fbm(s*30.)-.5)*.9);float pt=smoothstep(.34,.72,fbm(s*4.5+11.));float em=(smoothstep(.16,.0,vo.x)+smoothstep(.55,.0,vo.x)*.22)*pt*(.55+.45*sin(t*2.4+vo.y*30.+n(s*3.)*9.))*ch*(1.-smoothstep(5.5,7.0,t+vo.y*.9))*ds;col+=vec3(.03,.50,.10)*em+vec3(.65,.75,.18)*em*em*em;}
// ---- Fogo e fumaça da simulação, com um pouco de detalhe fino
vec2 vel=texture2D(V,v).xy;vec2 uv=v+(vec2(n(s*42.+vec2(0.,-t*5.)),n(s*42.+vec2(9.,-t*5.)))-.5)*.0065/vec2(A,1.);vec2 H=tx(uv);
vec2 lo=vec2(0.);for(int i=0;i<8;i++){float an=float(i)*.785;lo+=texture2D(T,v+vec2(cos(an)/A,sin(an))*.075).xy+texture2D(T,v+vec2(cos(an+.4)/A,sin(an+.4))*.17).xy*.6;}lo/=12.8;
col+=vec3(.03,.42,.11)*lo.x*(.95+.12*sin(t*23.)*sin(t*17.))*(.35+.65*ds);
float sm=smoothstep(.08,.75,H.y)*.62*(.25+.75*ds);col=col*(1.-sm)+(vec3(.020,.034,.026)+vec3(.02,.20,.06)*lo.x)*sm;a=a+(1.-a)*sm;
float x=H.x*(.78+.44*fbm(s*vec2(26.,15.)+vec2(0.,-t*4.5)))*ds;x=max(0.,x-.05)*.84;
vec3 fc=vec3(.86*pow(x,3.2),1.02*pow(x,1.25),.30*pow(x,5.5)+.10*x*exp(-x*3.));float fa=smoothstep(.02,.48,x);col=col*(1.-fa*.92)+fc;a=a+(1.-a)*fa*.96;
// Faíscas que sobem do fogo
for(int L=0;L<3;L++){float fl=float(L);float sc1=24.+fl*13.;vec2 g=vec2(s.x+.030*sin(s.y*9.+t*2.2+fl*2.)+.012*sin(s.y*31.-t*5.),s.y-t*(.34+.12*fl))*sc1;vec2 id=floor(g);float r1=h(id+fl*31.);if(r1>.86){vec2 o=fract(g)-.5-(vec2(h(id+3.),h(id+5.))-.5)*.5;float b=exp(-o.x*o.x*170.-o.y*o.y*60.);float tk=.2+.8*pow(.5+.5*sin(t*(9.+r1*20.)+r1*90.),2.);col+=vec3(.78,1.,.45)*b*smoothstep(.05,.28,lo.x)*tk*1.4*ds;}}
col=mix(col,.7+.3*(1.-exp(-(col-.7)/.3)),step(.7,col));float fade=smoothstep(0.,.25,t)*smoothstep(${DURATION.toFixed(2)},${(DURATION - .4).toFixed(2)},t);
float m=max(col.r,max(col.g,col.b));a=clamp(max(a,m*.8),0.,1.);gl_FragColor=vec4(col,a)*fade;}`,
};

function makeLayer() {
  const cv = document.createElement("canvas");
  cv.id = "drc-dragon-shadow";
  Object.assign(cv.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "9999" });
  const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return null;
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const vs = sh(gl.VERTEX_SHADER, VS), prog = {};
  for (const [name, src] of Object.entries(PASS)) {
    const pr = gl.createProgram(), loc = {};
    gl.attachShader(pr, vs); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, HEAD + src)); gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    prog[name] = { pr, at: (u) => (loc[u] ??= gl.getUniformLocation(pr, u)) };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);
  const target = (w, hh) => {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, hh, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [p, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, val);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("framebuffer");
    gl.viewport(0, 0, w, hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h: hh };
  };
  return { cv, gl, prog, target };
}

/** Onde ela está no instante t, em alturas de tela (mesma conta do shader). */
function flight(t, A) {
  const k = t / FLIGHT, L = Math.hypot(A * 1.15, .62), dir = [A * 1.15 / L, .62 / L], nor = [-dir[1], dir[0]];
  const go = k + .085 * Math.sin(2 * Math.PI * k), al = Math.pow(Math.abs(k - .5) * 2, 1.5), sc = 1.06 + (.74 - 1.06) * al;
  const d = (-1 + 2 * go) * (A * .5 + 1.05), n = .10 * Math.sin(k * Math.PI) - .03;
  const head = d + .55 * sc, side = Math.sin(t * 3.4 + .6);   // a cabeça varre de um lado para o outro
  const to = (x, y) => [dir[0] * x + nor[0] * y, dir[1] * x + nor[1] * y];
  return { dir, nor, side, mouth: to(head, n), hit: to(head + JET, n + side * .12) };
}

/**
 * Mostra a sombra passando e o fogo.
 * root: pasta do módulo (para achar a imagem); die: posição do d20 na tela, { x, y, r } em alturas de tela a partir do centro.
 */
export function playDragonShadow(root, die = null) {
  if (running) return running;
  running = (async () => {
    let layer = null;
    try {
      const img = new Image();
      img.src = `${root}assets/img/draconisa_sombra.webp`;
      await img.decode();
      layer = makeLayer();
      if (!layer) return;
      const { cv, gl, prog, target } = layer;
      const imgTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      for (const [p, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, val);
      const A = window.innerWidth / window.innerHeight, sw = Math.round(SIM * A), dw = Math.round(DYE * A);
      let V = [target(sw, SIM), target(sw, SIM)], P = [target(sw, SIM), target(sw, SIM)], T = [target(dw, DYE), target(dw, DYE)];
      const B = target(sw, SIM), px = [1 / sw, 1 / SIM];
      const trail = new Float32Array(SAMPLES * 3);
      for (let i = 0; i < SAMPLES; i++) {
        const ti = BREATH[0] + .14 + (BREATH[1] - BREATH[0]) * i / (SAMPLES - 1);
        trail.set([...flight(ti, A).hit, ti], i * 3);
      }
      const draw = (name, out, t, tex, extra) => {
        const { pr, at } = prog[name], f = flight(t, A);
        gl.useProgram(pr);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out?.fb ?? null);
        gl.viewport(0, 0, out?.w ?? cv.width, out?.h ?? cv.height);
        Object.entries(tex).forEach(([u, x], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.tex ?? x); gl.uniform1i(at(u), i); });
        const on = Math.min(1, Math.max(0, (t - BREATH[0]) / .16)) * Math.min(1, Math.max(0, (BREATH[1] + .15 - t) / .22));
        gl.uniform1f(at("A"), A); gl.uniform1f(at("t"), t); gl.uniform1f(at("dt"), STEP); gl.uniform2f(at("px"), ...px);
        gl.uniform2f(at("dir"), ...f.dir); gl.uniform2f(at("nor"), ...f.nor); gl.uniform3fv(at("path"), trail); gl.uniform4f(at("mouth"), ...f.mouth, f.side, on);
        extra?.(at);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const step = (t) => {
        draw("force", V[1], t, { V: V[0], T: T[0] }); V.reverse();
        draw("div", B, t, { V: V[0], T: T[0] });
        for (let i = 0; i < 14; i++) { draw("jac", P[1], t, { P: P[0], B }); P.reverse(); }
        draw("grad", V[1], t, { V: V[0], P: P[0] }); V.reverse();
        draw("heat", T[1], t, { V: V[0], T: T[0] }); T.reverse();
      };
      document.body.appendChild(cv);
      await new Promise((done, fail) => {
        let t0 = null, sim = BREATH[0] - .05;
        const frame = (now) => {
          try {
            t0 ??= now;
            const t = (now - t0) / 1000;
            if (t > DURATION) return done();
            // Avança a simulação até o instante atual; num computador lento, ela pula em vez de travar.
            let left = 4;
            while (sim < t && left-- > 0) { step(sim); sim += STEP; }
            if (sim < t) sim = t;
            const s = Math.min(1, 1080 / window.innerHeight), w = Math.round(window.innerWidth * s), hh = Math.round(window.innerHeight * s);
            if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
            draw("final", null, t, { img: imgTex, T: T[0], V: V[0] }, (at) => {
              gl.uniform2f(at("px"), 1 / dw, 1 / DYE); gl.uniform1f(at("k"), t / FLIGHT); gl.uniform1f(at("asp"), img.naturalWidth / img.naturalHeight);
              gl.uniform3f(at("die"), die?.x ?? 0, die?.y ?? 0, die?.r ?? 0);
            });
            requestAnimationFrame(frame);
          } catch (err) { fail(err); }
        };
        requestAnimationFrame(frame);
      });
    } catch (err) {
      console.error("Dados do Reinado da Draconisa | sombra", err);
    } finally {
      layer?.gl.getExtension("WEBGL_lose_context")?.loseContext();
      layer?.cv.remove();
      running = null;
    }
  })();
  return running;
}
