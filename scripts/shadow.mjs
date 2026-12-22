// 20 natural no d20 do Olhar da Draconisa: a sombra da Draconisa atravessa toda a mesa.
// É uma camada WebGL própria por cima da tela do Foundry (não só da cena dos dados).
// Ela desce, passa rente (sombra grande e nítida) e sobe de novo, batendo as asas,
// com o corpo ondulando, o vento da passagem e brasas verdes no rastro.

const DURATION = 4.2;            // segundos
let running = null;

const VS = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const FS = `precision highp float;varying vec2 v;uniform sampler2D img;uniform vec2 res;uniform float t,k,asp;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+3.)*.3+n(p*4.3+7.)*.15;}
// p em alturas de tela, com a origem na Draconisa e x na direção do voo.
float alt;float sc;
float body(vec2 p){p/=sc;vec2 q=p;q.y+=.035*sin(p.x*5.+t*6.)*smoothstep(.15,-.75,p.x);
float f=.80+.20*cos(t*5.2);float w=.045;float a=abs(q.y);float y=a<w?q.y:sign(q.y)*(w+(a-w)/f);q.x+=(1.-f)*.55*max(a-w,0.);
vec2 u=vec2(q.x/asp,q.y)+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;return texture2D(img,vec2(u.x,1.-(y+.5))).a;}
float soft(vec2 p,float r){float s=0.,g=h(gl_FragCoord.xy)*6.283;for(int i=0;i<20;i++){float fi=float(i)+.5;float a=fi*2.39996+g;s+=body(p+vec2(cos(a),sin(a))*r*sqrt(fi/20.));}return s/20.;}
void main(){vec2 s=(v-.5)*vec2(res.x/res.y,1.);float A=res.x/res.y;
vec2 dir=normalize(vec2(A*1.15,.62)),nor=vec2(-dir.y,dir.x);float e=k*k*(3.-2.*k);float go=k+.085*sin(6.28318*k);
vec2 c=dir*mix(-1.,1.,go)*(A*.5+1.05)+nor*(.10*sin(k*3.1416)-.03);
alt=pow(abs(k-.5)*2.,1.5);sc=mix(1.06,.74,alt);
vec2 q=s-c;vec2 p=vec2(dot(q,dir),dot(q,nor));
float near=1.-alt;float sh=soft(p,mix(.007,.040,alt));
float dark=sin(clamp(k,0.,1.)*3.1416);
// Sombra azul-escura, mais nítida quando ela passa rente
float a=sh*mix(.50,.90,near);a=max(a,dark*(.0+.20*smoothstep(.45,1.1,length(s*vec2(.85,1.1)))));
vec3 col=vec3(.012,.010,.030)*a;
// Luar em volta dela, para a silhueta se destacar em qualquer mapa
float moon=dark*exp(-dot(q,q)*.75)*(1.-sh);col+=vec3(.26,.36,.40)*moon*.46;
// Vento da passagem: riscos e poeira que ela arrasta
float wake=smoothstep(.1,-.5,p.x)*smoothstep(-2.4,-.7,p.x)*exp(-p.y*p.y*2.2)*near;
float ln=pow(n(vec2(p.x*1.4+t*7.,p.y*34.)),9.)*n(vec2(p.x*3.+t*9.,p.y*9.+4.));col+=vec3(.55,.62,.66)*ln*wake*1.1;
float du=smoothstep(.52,.86,fbm(vec2(p.x*2.2+t*2.6,p.y*3.-t*.4)))*(1.-sh);col+=vec3(.28,.25,.27)*du*wake*.30;a=max(a,du*wake*.22);
// Brasas verdes
for(int L=0;L<3;L++){float fl=float(L);vec2 g=vec2(p.x+t*(.5+.22*fl),p.y+.10*sin(t*1.7+p.x*4.+fl*2.))*(13.+fl*7.);vec2 id=floor(g);float r=h(id+fl*17.);if(r>.88){vec2 o=fract(g)-.5-(vec2(h(id+3.),h(id+9.))-.5)*.6;o.x*=.45;float b=exp(-dot(o,o)*(70.+60.*r));float tw=.35+.65*abs(sin(t*(5.+r*9.)+r*60.));
col+=mix(vec3(.10,1.,.38),vec3(.75,1.,.35),h(id+5.))*b*tw*smoothstep(.55,-.25,p.x)*smoothstep(-2.3,-.6,p.x)*exp(-p.y*p.y*1.5)*1.25*smoothstep(1.,.35,alt);}}
float fade=smoothstep(0.,.06,k)*smoothstep(1.,.92,k);float m=max(col.r,max(col.g,col.b));a=clamp(max(a,m*.8),0.,1.);
gl_FragColor=vec4(col,a)*fade;}`;

function makeLayer() {
  const cv = document.createElement("canvas");
  cv.id = "drc-dragon-shadow";
  Object.assign(cv.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "9999" });
  const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr); gl.useProgram(pr);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return { cv, gl, loc: (n) => gl.getUniformLocation(pr, n) };
}

/** Mostra a sombra passando. root: pasta do módulo (para achar a imagem). */
export function playDragonShadow(root) {
  if (running) return running;
  running = (async () => {
    let layer = null;
    try {
      const img = new Image();
      img.src = `${root}assets/img/draconisa_sombra.webp`;
      await img.decode();
      layer = makeLayer();
      if (!layer) return;
      const { cv, gl, loc } = layer;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
      const ut = loc("t"), uk = loc("k"), ur = loc("res");
      gl.uniform1f(loc("asp"), img.naturalWidth / img.naturalHeight);
      document.body.appendChild(cv);
      await new Promise((done) => {
        let t0 = null;
        const frame = (now) => {
          t0 ??= now;
          const t = (now - t0) / 1000;
          if (t > DURATION) return done();
          // A sombra é suave: 1080 linhas bastam, mesmo em telas maiores.
          const s = Math.min(1, 1080 / window.innerHeight), w = Math.round(window.innerWidth * s), hh = Math.round(window.innerHeight * s);
          if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; gl.viewport(0, 0, w, hh); }
          gl.uniform1f(ut, t); gl.uniform1f(uk, t / DURATION); gl.uniform2f(ur, w, hh);
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
          requestAnimationFrame(frame);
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
