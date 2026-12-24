// Apresentação marítima v6 · motor "foto ao vivo" (feito a partir do conceito A da v5 realista)
// Petroleiro genérico em mar aberto, num dia de sol, desenhado ao vivo com three.js 0.187 (WebGL 2).
// Céu: foto real de céu limpo com o sol baixo + nuvens de outra foto real, andando devagar. A mesma foto acende o navio (PMREM).
// Mar: ondas de Gerstner + mapa de normais real, reflexo do céu, caminho de luz do sol, espuma, esteira, sombra e reflexo do navio.
// Navio: feito por código, sem nome, número, marca nem bandeira; chaminé lisa, de uma cor só.
// Sem texto nenhum na cena: TXT_PT e TXT_EN ficam vazias (o _montar.mjs lê as duas).
// Sem WebGL 2, ou se algo falhar, o deck fica igual à v4 sem 3D (data-3d="sem"). Tecla L desliga e liga.
// Partes: cabeça e casco vêm do A (_historico/a-original/foto3d.js); céu, mar, convés, casario, luz, poses e laço são da v6.
(function () {
  "use strict";
  const raiz = document.documentElement, sem = () => { raiz.dataset["3d"] = "sem"; };
  const T = window.THREE, m3d = document.getElementById("m3d"), veu = document.getElementById("veu");
  if (!T || !m3d || !veu || typeof window.show !== "function" || typeof S === "undefined" || S.length !== 16) return sem();
  const cv = document.createElement("canvas");
  cv.id = "m3d-gl"; cv.setAttribute("aria-hidden", "true");
  let gl = null;
  try { gl = cv.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" }); } catch (e) { gl = null; }
  if (!gl) return sem();

  // este motor não escreve nada sobre a cena (filme limpo): a lista fica vazia, e o _montar confere a lista assim mesmo
  const TXT_PT = [];
  const TXT_EN = [];

  // as texturas chegam num arquivo à parte; só depois de todas decodificadas a cena é montada
  const base = ((document.currentScript && document.currentScript.src) || "_3d/foto3d.js").replace(/[^/]*$/, "");
  const NOMES = ["ceu-limpo-2k", "nuvens-4k", "agua-normal-1k", "aco-cor-512", "aco-normal-1k", "aco-rugosidade-1k", "ferrugem-cor-512"];
  const falhou = (e) => { raiz.dataset.erro3d = String((e && e.message) || e).slice(0, 300); const v2 = document.getElementById("veu2"); if (v2) v2.remove(); cv.remove(); sem(); };
  const pacote = document.createElement("script");
  pacote.src = base + "foto3d-tex.js";
  pacote.onerror = () => sem();
  pacote.onload = () => {
    const D = window.TEX3D || {};
    Promise.all(NOMES.map((n) => new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error("textura " + n)); im.src = D[n] || ""; })))
      .then((ims) => { const IM = {}; NOMES.forEach((n, k) => { IM[n] = ims[k]; }); monta(IM); }).catch(falhou);
  };
  document.head.appendChild(pacote);

  function monta(IM) {
  const W = 1280, H = 720;
  const sm = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const V3 = (a) => new T.Vector3(a[0], a[1], a[2]);
  const lento = matchMedia("(prefers-reduced-motion: reduce)");
  const semente = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const U = (o) => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; };
  const celular = innerWidth < 900;

  const R = new T.WebGLRenderer({ canvas: cv, context: gl, antialias: true });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1; // vale para o navio; o céu é foto já revelada e o mar acompanha o céu
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; // a sombra só é refeita quando o sol muda de lugar (troca de pose)
  const cena = new T.Scene();
  const cam = new T.PerspectiveCamera(17, W / H, 2, 60000);
  cena.fog = new T.FogExp2(0xffffff, .0001);

  // ---------- sol baixo de dia claro: 18,6° de altura, a mesma da foto do céu limpo. O azimute é por pose (campo "sol"), em graus a partir
  // da proa +x, girando para boreste +z. Nos slides de solução o sol vem de bombordo, o lado da câmera (navio aceso);
  // na capa e no fecho a câmera olha para ele: sol no quadro e caminho de luz na água.
  const SOL_EL = 18.6 * Math.PI / 180, SOL_U = .5986, AZ0 = -125; // -125: luz de 3/4 no costado de bombordo (com -100 ela batia chapada e o casco sumia no mar) // SOL_U = posição do sol na largura da foto (medida na imagem)
  const SOL = new T.Vector3(Math.cos(SOL_EL) * Math.cos(AZ0 * Math.PI / 180), Math.sin(SOL_EL), Math.cos(SOL_EL) * Math.sin(AZ0 * Math.PI / 180));

  // ---------- céu: foto real de céu limpo (do horizonte ao alto) + nuvens de outra foto real por cima, andando devagar
  const tex = (img, o) => { const t = new T.Texture(img); Object.assign(t, o); t.needsUpdate = true; return t; };
  const tela = (w, h, desenho) => { const c = document.createElement("canvas"); c.width = w; c.height = h; desenho(c.getContext("2d"), w, h); return c; };
  const CEU = { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false };
  const uCeu = U({ uLimpo: tex(IM["ceu-limpo-2k"], CEU), uNuv: tex(IM["nuvens-4k"], CEU), uGiro: SOL_U - AZ0 / 360, uNuvU: 0, uSun: SOL, uAzul: 0 });
  // as contas de cor são em luz linear; a saída converte para sRGB e põe um grão de 1/255 contra faixas no degradê
  const GL_HORIZ = `
uniform vec3 uSun;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// névoa limpa do horizonte: branco-azulada, mais quente e mais clara para o lado do sol
vec3 horiz(vec3 d){ float a = max(dot(normalize(d.xz), normalize(uSun.xz)), 0.); float a2 = a * a, a8 = a2 * a2; a8 *= a8; return mix(vec3(.56, .70, .83), vec3(1., .95, .84), a8 * a8 * a8 * .6 + a2 * a2 * a2 * .15); }
// céu sem foto, para o reflexo na água: da névoa do horizonte ao azul do alto (cores medidas na foto)
vec3 ceuLiso(vec3 d){ float y = max(d.y, 0.); return mix(horiz(d), mix(vec3(.11, .27, .60), vec3(.05, .12, .36), y), 1. - exp(-y * 5.)); }
`;
  const GL_CEU = GL_HORIZ + `
uniform sampler2D uLimpo, uNuv; uniform float uGiro, uNuvU;
vec3 ceuFoto(vec3 d){
  float el = asin(clamp(d.y, 0., 1.)) * .63662;
  // abaixo de 7,5° a foto tem névoa bege e uma fumaça ao longe: repete a linha de 7,5° e funde com a névoa limpa
  vec3 c = texture2D(uLimpo, vec2(atan(d.z, d.x) * .15915494 + uGiro, max(el, .084))).rgb;
  return mix(c, horiz(d), exp(-max(d.y, 0.) * 13.));
}
vec4 nuvem(vec3 d){
  float el = asin(clamp(d.y, 0., 1.)) * 57.2958;
  vec3 n = texture2D(uNuv, vec2(atan(d.z, d.x) * .15915494 + uNuvU, (el + .7) / 45.)).rgb;
  float mx = max(n.r, max(n.g, n.b)), sat = 1. - min(n.r, min(n.g, n.b)) / max(mx, .001);
  // a nuvem é o que a foto tem de quase sem cor; o azul dela fica de fora. Some perto do horizonte, no alto e em cima do sol
  float a = smoothstep(.55, .25, sat) * smoothstep(3., 8., el) * smoothstep(41., 33., el) * smoothstep(.996, .984, dot(d, uSun));
  float l = dot(n, vec3(.3, .6, .1));
  return vec4(mix(vec3(.60, .68, .80), vec3(1., .98, .94), smoothstep(.22, .55, l)), a);
}
`;
  const GL_SAIDA = "\n#include <colorspace_fragment>\ngl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) / 255.;\n";
  // o céu é desenhado por último, só onde não há navio nem mar (profundidade no fundo)
  const ceu = new T.Mesh(new T.SphereGeometry(20000, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: uCeu,
    vertexShader: "varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}",
    fragmentShader: GL_CEU + `uniform float uAzul; varying vec3 vD;
void main(){
  vec3 d = normalize(vD), c = ceuFoto(d);
  float m = max(dot(d, uSun), 0.);
  // a foto traz o sol como uma mancha branca estourada de uns 6°: ela volta ao azul-claro em volta, e entram um disco nítido e um halo quente
  c = mix(c, vec3(.42, .60, .84), smoothstep(.986, .9988, m) * .8);
  // mais azul no alto, longe do sol (capa e fecho, onde o quadro é todo céu baixo e leitoso)
  c = mix(c, c * vec3(.70, .83, 1.), uAzul * smoothstep(0., .28, d.y) * (1. - smoothstep(.988, .998, m)));
  vec4 n = nuvem(d); c = mix(c, n.rgb, n.a * .9);
  c += vec3(1., .84, .58) * (pow(m, 3000.) * 1.4 + pow(m, 420.) * .30 + pow(m, 70.) * .07);
  c = mix(c, vec3(1.7, 1.6, 1.45), smoothstep(.99990, .99996, m));
  gl_FragColor = vec4(c, 1.);` + GL_SAIDA + "}",
  }));
  ceu.renderOrder = 10; ceu.frustumCulled = false; cena.add(ceu);

  // a luz do ambiente sai da mesma foto (PMREM): em cima o céu, embaixo o azul do mar. Feita uma vez; quando o sol muda de lado, ela gira junto
  (function ambiente() {
    const c2 = new T.Scene();
    c2.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, uniforms: uCeu,
      vertexShader: "varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: GL_CEU + "varying vec3 vD;void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(d.y > 0. ? ceuFoto(d) : mix(vec3(.03, .13, .30), horiz(d), exp(d.y * 7.)), 1.); }",
    })));
    const pm = new T.PMREMGenerator(R);
    cena.environment = pm.fromScene(c2, 0, .1, 100).texture; cena.environmentIntensity = 1.7; pm.dispose();
  })();

  // =====================================================================================
  // o mar: ondas de Gerstner + mapa de normais real em 3 ou 4 tamanhos, azul vivo de sol, reflexo do céu, caminho de luz,
  // carneirinhos, sombra e reflexo do navio, esteira larga e onda de proa. Tudo numa passada só.
  // =====================================================================================
  const tNrm = tex(IM["agua-normal-1k"], { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4 });
  const WAVES = [[1, .3, 170, .065], [.75, -.62, 96, .072], [.18, 1, 57, .085], [-.5, .82, 33, .085]]; // direção x, z · comprimento (m) · inclinação
  const DK = 11.5; // altura do convés sobre a água
  const marGeo = (() => { // malha fina perto do navio e larga ao longe, até 30 km
    const N = 360, pos = new Float32Array((N + 1) * (N + 1) * 3), ix = new Uint32Array(N * N * 6);
    for (let j = 0, k = 0; j <= N; j++) for (let q = 0; q <= N; q++, k += 3) { const u = q / N * 2 - 1, v = j / N * 2 - 1; pos[k] = 30000 * u * u * u; pos[k + 1] = 0; pos[k + 2] = 30000 * v * v * v; }
    for (let j = 0, k = 0; j < N; j++) for (let q = 0; q < N; q++) { const a = j * (N + 1) + q, b = a + 1, c = a + N + 1, d = c + 1; ix[k++] = a; ix[k++] = c; ix[k++] = b; ix[k++] = b; ix[k++] = c; ix[k++] = d; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); return g;
  })();
  const GL_ONDAS = "uniform vec4 uWv[4]; uniform float uWo[4]; uniform float uT, uFlow; uniform vec3 uCam;\nvarying vec3 vW; varying vec2 vP; varying float vAtt;\n";
  const marMat = new T.ShaderMaterial({
    fog: false,
    uniforms: Object.assign(U({ uT: 0, uFlow: 0, uCam: new T.Vector3(), uFogK: 1e-4, uNrm: tNrm, uDK: DK, uQ: 3, uLado: 1 }), { uSun: uCeu.uSun,
      // por onda: direção (x, z), número de onda k, inclinação; e a velocidade angular (raiz de g·k)
      uWv: { value: WAVES.map((w) => { const l = Math.hypot(w[0], w[1]); return new T.Vector4(w[0] / l, w[1] / l, 6.2832 / w[2], w[3]); }) },
      uWo: { value: WAVES.map((w) => Math.sqrt(9.8 * 6.2832 / w[2])) } }),
    vertexShader: GL_ONDAS + `
void main(){
  vec3 w = (modelMatrix * vec4(position, 1.)).xyz;
  vec2 p = w.xz + vec2(uFlow, 0.);
  float att = 1. - smoothstep(1500., 7000., length(w.xz - uCam.xz));
  vec3 d = vec3(0.);
  for (int i = 0; i < 4; i++){ vec4 g = uWv[i]; float f = g.z * dot(g.xy, p) - uWo[i] * uT, a = g.w / g.z; d.xz += g.xy * (a * cos(f)); d.y += a * sin(f); }
  // perto do casco a água fica quase parada (as ondas não cortam o costado), e volta ao normal aos poucos
  float casco = 1. - .9 * (1. - smoothstep(0., 110., abs(w.z) - 30.)) * smoothstep(-280., -190., w.x) * smoothstep(260., 190., w.x);
  w += d * att * casco; vW = w; vP = p; vAtt = att * casco;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`,
    fragmentShader: GL_HORIZ + GL_ONDAS + `
uniform float uFogK, uDK, uQ, uLado; uniform sampler2D uNrm;
const vec3 SOLC = vec3(1., .78, .45);
float hb(float x){ if (x > 95.) return 30. * sqrt(max(0., 1. - pow((x - 95.) / 72., 2.))); return 30. * (.64 + .36 * smoothstep(-165., -110., x)); }
// sombra do navio na água: o raio que sai do ponto para o sol, entre as alturas t0 e t1, passa por cima da caixa [lo, hi]?
float faixa(vec2 o, vec2 d, float t0, float t1, vec2 lo, vec2 hi){
  vec2 dd = vec2(abs(d.x) < 1e-4 ? 1e-4 : d.x, abs(d.y) < 1e-4 ? 1e-4 : d.y);
  vec2 a = (lo - o) / dd, b = (hi - o) / dd, mn = min(a, b), mx = max(a, b);
  return smoothstep(0., 1.2, min(min(mx.x, mx.y), t1) - max(max(mn.x, mn.y), t0));
}
float sombra(vec2 s){
  vec2 k = uSun.xz / max(uSun.y, .12); float D = uDK;
  float o = faixa(s, k, 0., D, vec2(-165., -30.), vec2(105., 30.));
  o = max(o, faixa(s, k, 0., D + 3., vec2(105., -20.), vec2(165., 20.)));
  o = max(o, faixa(s, k, D, D + 18., vec2(-148., -20.), vec2(-116., 20.)));
  if (uQ > .5) {
    o = max(o, faixa(s, k, D, D + 14., vec2(-161., -8.), vec2(-148., 8.)));
    o = max(o, faixa(s, k, D + 18., D + 21.8, vec2(-131., -29.5), vec2(-119., 29.5)));
    o = max(o, faixa(s, k, D + 14., D + 28., vec2(-158., -5.), vec2(-150., 5.)));
  }
  return o;
}
// distância, rente à água, do ponto até a caixa na direção d (1e4 = não passa por ela): para o reflexo do navio
float ate(vec2 o, vec2 d, vec2 lo, vec2 hi){
  vec2 inv = 1. / (d + vec2(1e-5)), a = (lo - o) * inv, b = (hi - o) * inv, mn = min(a, b), mx = max(a, b);
  float tn = max(mn.x, mn.y), tf = min(mx.x, mx.y);
  return tf > max(tn, 0.) ? max(tn, 0.) : 1e4;
}
// das ondinhas que refletem para cima, que fração devolve algo abaixo da altura angular e? (g = ângulo do olhar com a água)
#define FR(e) clamp((1. / (1. + exp(-9.4 * ((e) - g))) - L0) / (1. - L0), 0., 1.)
void main(){
  vec3 Vv = uCam - vW; float dist = length(Vv); vec3 V = Vv / dist;
  vec2 p = vP, gr = vec2(0.), s = vW.xz; float hh = 0.;
  for (int i = 0; i < 4; i++){ vec4 g = uWv[i]; float f = g.z * dot(g.xy, p) - uWo[i] * uT; gr += g.xy * (g.w * cos(f)); hh += g.w / g.z * sin(f); }
  gr *= vAtt; hh *= vAtt;
  // marola: o mapa de normais real em 3 tamanhos (4 nos níveis altos), cada um andando para um lado
  float det = exp(-dist / 1100.);
  vec3 t1 = texture2D(uNrm, p / 211. + vec2(uT * .004, uT * .0017)).xyz;
  vec3 t2 = texture2D(uNrm, mat2(.8, .6, -.6, .8) * p / 67. + vec2(-uT * .009, uT * .006)).xyz;
  vec2 n0 = texture2D(uNrm, p / 1700. + vec2(uT * .0007, 0.)).xy;
  float raj = smoothstep(.2, .8, n0.x); // rajadas de vento: manchas mais e menos crespas
  vec2 dn = (n0 * 2. - 1.) * .35 + (t1.xy * 2. - 1.) * .6 + (t2.xy * 2. - 1.) * .5;
  if (uQ > 1.5) dn += (texture2D(uNrm, mat2(.28, -.96, .96, .28) * p / 17. + vec2(uT * .021, -uT * .013)).xy * 2. - 1.) * .75 * det;
  dn *= .52 + .3 * raj;
  vec3 N = normalize(vec3(-gr.x - dn.x, 1., -gr.y - dn.y));
  float NL = max(dot(N, uSun), 0.), NV = max(dot(N, V), 0.);
  // reflexo do céu, com o Fresnel de mar crespo (Bruneton 2010)
  float sig = mix(.17, .06, det) * (.88 + .24 * raj);
  float F = .02 + .98 * pow(1. - NV, 5. * exp(-2.69 * sig)) / (1. + 22.7 * pow(sig, 1.5));
  vec3 Rr = reflect(-V, N); Rr.y = abs(Rr.y);
  vec3 refl = ceuLiso(normalize(Rr + vec3(0., sig * 1.1, 0.)));
  float sh = 1., foam = 0., turq = 0., ao = 1.;
  if (abs(s.x) < 2800. && abs(s.y) < 1400.) {
    sh = 1. - sombra(s) * .78;
    // reflexo do navio: o casco (2 caixas) em todos os níveis; a superestrutura clara a partir do nível 1
    vec2 dh = normalize(-V.xz + dn * .5);
    float g = asin(clamp(V.y, 0., 1.)), L0 = 1. / (1. + exp(9.4 * g));
    float d1 = min(ate(s, dh, vec2(-165., -29.5), vec2(112., 29.5)), ate(s, dh, vec2(112., -17.), vec2(165., 17.)));
    float eh = d1 < 9000. ? FR(atan(uDK + 1., d1)) * exp(-d1 / 320.) : 0.;
    if (uQ > .5) {
      float d2 = ate(s, dh, vec2(-148., -20.), vec2(-116., 20.));
      float es = d2 < 9000. ? max(FR(atan(uDK + 22., d2)) - FR(atan(uDK, d2)), 0.) * exp(-d2 / 140.) : 0.;
      refl = mix(refl, vec3(.62, .66, .70) * uLado, es * .6);
    }
    refl = mix(refl, vec3(.035, .105, .26) * uLado, eh * .88);
    // espuma: a renda sai do próprio mapa de normais
    float gran = smoothstep(.40, .62, t2.x + (t1.y - .5) * .8);
    float atras = -163. - s.x, ww = 20. + max(atras, 0.) * .055;
    float fx = smoothstep(-22., 6., atras) * (1. - smoothstep(ww * .45, ww, abs(s.y)));
    float borda = smoothstep(ww * .5, ww * .85, abs(s.y)) * (1. - smoothstep(ww * .85, ww * 1.2, abs(s.y))) * smoothstep(0., 40., atras);
    foam += fx * exp(-max(atras, 0.) / 240.) * (.5 + .6 * gran);          // fervura logo atrás da popa
    foam += borda * exp(-max(atras, 0.) / 600.) * gran * .7;               // as duas linhas que abrem atrás
    turq = fx * exp(-max(atras, 0.) / 650.);                               // água mexida, mais clara, por uns 600 m (mais curta: não passa por trás das telas)
    float bx = 172. - s.x;
    if (bx > 0.) {                                                         // onda de proa: dois braços em V (19°)
      float arm = abs(abs(s.y) - (2. + .34 * bx));
      foam += exp(-arm / (2. + bx * .02)) * exp(-bx / 320.) * smoothstep(0., 12., bx) * (.3 + .7 * gran) * 1.1;
    }
    float lado = abs(s.y) - hb(s.x), junto = step(-.6, lado) * step(-166., s.x) * step(s.x, 169.), naProa = smoothstep(90., 165., s.x);
    ao = 1. - .42 * exp(-max(lado, 0.) / 8.) * junto;                      // sombra de contato: a água escurece rente ao casco
    foam += exp(-max(lado, 0.) / (2.6 + 3. * naProa)) * junto * (.3 + .6 * gran) * (1. + 1.3 * naProa); // espuma colada no costado, mais forte na proa
    foam += exp(-length(vec2((s.x - 174.) * .3, s.y)) / 7.) * 1.1;         // bigode na roda de proa
  }
  float crest = clamp(hh / 1.2, 0., 1.);
  foam += smoothstep(.5, .95, crest) * smoothstep(.55, .68, t2.x) * (.25 + .6 * raj) * .8 * smoothstep(250., 700., dist); // carneirinhos
  // corpo da água: azul vivo de sol; contra o sol, a crista deixa passar luz esverdeada
  float contra = pow(max(dot(normalize(V.xz), -normalize(uSun.xz)), 0.), 3.);
  float sss = contra * (.25 + .6 * crest) * sh;
  vec3 corpo = mix(vec3(.008, .105, .36), vec3(.03, .32, .44), clamp(sss * .6 + crest * .10, 0., 1.)) * (.62 + 1.15 * NL * sh);
  vec3 col = mix(corpo, refl, F);
  // o sol na água: mancha larga (o caminho de luz, quando a câmera olha para ele) e faíscas
  vec3 Nm = normalize(vec3(-gr.x - dn.x * .5, 1., -gr.y - dn.y * .5)), Hh = normalize(V + uSun);
  float nh2 = dot(Nm, Hh); nh2 *= nh2;
  float s2 = mix(.05, .014, det), D = exp(-(1. - nh2) / (nh2 * s2)) / (3.1416 * s2 * nh2 * nh2);
  float Fh = .02 + .98 * pow(1. - max(dot(Hh, V), 0.), 5.);
  float brilho = 1.15 * (1. - exp(-D * Fh * .06 / max(dot(Nm, V), .15))); // sobe macio: o caminho de luz fica dourado e com textura, sem virar chapa branca
  if (uQ > 1.5) brilho += min(pow(max(dot(reflect(-V, N), uSun), 0.), 1400.) * 26. * det, 1.5);
  col = col * (1. - .5 * min(brilho * sh, 1.)) + SOLC * brilho * sh; // no caminho de luz o dourado toma o lugar de parte do azul
  col = mix(col, vec3(.035, .24, .32) * (.6 + 1.1 * NL * sh) + refl * .1, clamp(turq, 0., 1.) * .6);
  col *= ao;
  col = mix(col, vec3(.9, .93, .95) * (.5 + 1.3 * NL * sh), clamp(foam, 0., 1.) * .95);
  col = mix(col, horiz(-V), 1. - exp(-dist * uFogK));
  float mx = max(col.r, max(col.g, col.b)); if (mx > .72) col *= (.72 + .28 * (1. - exp(-(mx - .72) / .28))) / mx; // os brilhos fecham macio e guardam a cor: o caminho de luz fica dourado, sem chapa branca
  gl_FragColor = vec4(col, 1.);` + GL_SAIDA + "}",
  });
  const mar = new T.Mesh(marGeo, marMat); mar.frustumCulled = false; mar.renderOrder = 5; cena.add(mar);

  // =====================================================================================
  // o petroleiro genérico: 335 m, boca 60 m, convés a 11,5 m da água; proa para +x, boreste = +z. Sem nome, sem número, sem marca.
  // =====================================================================================
  const hbJS = (x) => (x > 95 ? 30 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 95) / 72, 2))) : 30 * (.64 + .36 * sm(-165, -110, x)));
  const pinta = (w, h, desenho, srgb = true) => { const t = new T.CanvasTexture(tela(w, h, desenho)); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  // fotos reais de aço pintado: o relevo e o brilho vão direto para o material; a cor entra como desgaste por cima da pintura
  const acoN = (rx, ry) => tex(IM["aco-normal-1k"], { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4, repeat: new T.Vector2(rx, ry) });
  const acoR = (rx, ry) => tex(IM["aco-rugosidade-1k"], { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4, repeat: new T.Vector2(rx, ry) });
  const padrao = (x, img, tam, filtro) => x.createPattern(tela(tam, tam, (k) => { if (filtro) k.filter = filtro; k.drawImage(img, 0, 0, tam, tam); }), "repeat");
  const desgaste = (x, w, h, tam, claro, escuro) => { // a foto de aço em cinza: clareia um pouco (sal, tinta gasta) e escurece um pouco (sujeira)
    const pd = padrao(x, IM["aco-cor-512"], tam, "grayscale(1) brightness(2.6) contrast(1.5)");
    x.save(); x.fillStyle = pd;
    x.globalCompositeOperation = "screen"; x.globalAlpha = claro; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = "multiply"; x.globalAlpha = escuro; x.fillRect(0, 0, w, h);
    x.restore();
  };
  const ferrugem = (x, w, h, tam, mascara, forca) => { // a foto de ferrugem aparece só onde a máscara deixa (escorridos, linha d'água, manchas)
    const c = tela(w, h, (k) => { k.fillStyle = padrao(k, IM["ferrugem-cor-512"], tam, "saturate(.85) brightness(.8)"); k.fillRect(0, 0, w, h); k.globalCompositeOperation = "destination-in"; k.drawImage(tela(w, h, mascara), 0, 0); });
    x.save(); x.globalAlpha = forca; x.drawImage(c, 0, 0); x.restore();
  };
  const navio = new T.Group(); cena.add(navio);
  const F = []; // o que gira (antenas do radar)
  const topo = (x) => DK + 4 * sm(122, 167, x), fundo = (x) => (x < -135 ? -16 + 12 * sm(-135, -165, x) : -16);
  const VH0 = -16, VH1 = DK + 6; // faixa de altura da textura do casco
  (function casco() {
    const NS = 120, NM = 28, pos = [], uv = [], idx = [];
    for (let s = 0; s <= NS; s++) {
      const x = -165 + 332 * s / NS, hb = Math.max(hbJS(x), .35), tp = topo(x), bt = fundo(x);
      const n = x > 95 ? 2.4 + 5.6 * Math.max(0, 1 - (x - 95) / 72) : lerp(8, 3, sm(-110, -165, x));
      for (let k = 0; k <= NM; k++) {
        const th = Math.PI * k / NM, c = Math.cos(th), sn = Math.abs(Math.sin(th));
        const y = tp - (tp - bt) * Math.pow(sn, 2 / n);
        const flare = 1 + .1 * sm(110, 167, x) * Math.max(0, y) / tp; // a proa abre para cima
        const z = hb * flare * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
        const xr = x + (9 * sm(120, 167, x) - 5 * sm(-152, -165, x)) * Math.max(0, (y - bt) / (tp - bt)); // roda de proa e espelho de popa inclinados
        pos.push(xr, y, z); uv.push((x + 165) / 341, (y - VH0) / (VH1 - VH0));
      }
    }
    for (let s = 0; s < NS; s++) for (let k = 0; k < NM; k++) { const a = s * (NM + 1) + k, b = a + NM + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    // espelho de popa: vértices próprios (senão a luz dele se mistura com a do costado)
    const c0 = pos.length / 3, ym = (topo(-165) + fundo(-165)) / 2; pos.push(-165, ym, 0); uv.push(0, (ym - VH0) / (VH1 - VH0));
    for (let k = 0; k <= NM; k++) { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); uv.push(0, uv[k * 2 + 1]); }
    for (let k = 0; k < NM; k++) idx.push(c0, c0 + k + 2, c0 + k + 1);
    idx.push(c0, c0 + 1, c0 + NM + 1);
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // pintura do casco: costado preto, vermelho de fundo até 2,6 m acima da água, chapas, marcas de calado, e por cima o desgaste das fotos
    const yv = (y, h) => h - (y - VH0) / (VH1 - VH0) * h, RUB = 2.6;
    const pintura = pinta(4096, 512, (x, w, h) => {
      const rnd = semente(19);
      x.fillStyle = "#142e4b"; x.fillRect(0, 0, w, h); // azul-marinho escuro: com #234f7d o casco ficava da mesma luz que o mar (1,2–1,6:1)
      x.fillStyle = "#8a2e22"; x.fillRect(0, yv(RUB, h), w, h);
      // chapas: emendas quase invisíveis, como num costado de verdade
      x.strokeStyle = "rgba(0,0,0,.3)"; x.lineWidth = 1;
      for (let y = 5.3; y < DK + 4; y += 2.7) { x.beginPath(); x.moveTo(0, yv(y, h) + .5); x.lineTo(w, yv(y, h) + .5); x.stroke(); }
      for (let k = 0; k < w; k += w / 38) { x.beginPath(); x.moveTo(k + .5, yv(DK + 5, h)); x.lineTo(k + .5, yv(RUB, h)); x.stroke(); }
      x.strokeStyle = "rgba(255,255,255,.035)";
      for (let y = 5.3; y < DK + 4; y += 2.7) { x.beginPath(); x.moveTo(0, yv(y, h) + 1.5); x.lineTo(w, yv(y, h) + 1.5); x.stroke(); }
      desgaste(x, w, h, 300, .1, .3);
      // marcas claras de defensa e de rebocador a meia altura (tinta raspada)
      for (let k = 0; k < 26; k++) { const px = rnd() * w, py = yv(4 + rnd() * 5, h), l = 30 + rnd() * 160; const g2 = x.createLinearGradient(px, 0, px + l, 0); g2.addColorStop(0, "rgba(150,155,160,0)"); g2.addColorStop(.5, `rgba(150,155,160,${.05 + rnd() * .09})`); g2.addColorStop(1, "rgba(150,155,160,0)"); x.fillStyle = g2; x.fillRect(px, py, l, 2 + rnd() * 9); }
      ferrugem(x, w, h, 256, (k) => {
        const lm = k.createLinearGradient(0, yv(RUB + 1.6, h), 0, yv(-.5, h)); // faixa da linha d'água
        lm.addColorStop(0, "rgba(0,0,0,0)"); lm.addColorStop(.5, "rgba(0,0,0,.55)"); lm.addColorStop(1, "rgba(0,0,0,.3)");
        k.fillStyle = lm; k.fillRect(0, yv(RUB + 1.6, h), w, yv(-.5, h) - yv(RUB + 1.6, h));
        const r2 = semente(23);
        for (let q = 0; q < 110; q++) { // escorridos que descem da borda do convés e dos embornais
          const px = r2() * w, y0 = yv(DK + (r2() < .7 ? .2 : -1 - r2() * 3), h), l = 20 + r2() * 110, lg = 1.5 + r2() * 5;
          const g2 = k.createLinearGradient(0, y0, 0, y0 + l); g2.addColorStop(0, `rgba(0,0,0,${.35 + r2() * .5})`); g2.addColorStop(1, "rgba(0,0,0,0)");
          k.fillStyle = g2; k.fillRect(px, y0, lg, l);
        }
        for (const xa of [318, 322]) { const px = xa / 341 * w, y0 = yv(DK - 1, h); const g2 = k.createLinearGradient(0, y0, 0, y0 + 150); g2.addColorStop(0, "rgba(0,0,0,.9)"); g2.addColorStop(1, "rgba(0,0,0,0)"); k.fillStyle = g2; k.fillRect(px - 9, y0, 18, 150); } // escovém da âncora
        for (let q = 0; q < 60; q++) { const px = r2() * w, py = yv(r2() * (DK + 2), h), rr = 5 + r2() * 26; const g2 = k.createRadialGradient(px, py, 0, px, py, rr); g2.addColorStop(0, `rgba(0,0,0,${.15 + r2() * .4})`); g2.addColorStop(1, "rgba(0,0,0,0)"); k.fillStyle = g2; k.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
      }, .8);
      const mo = x.createLinearGradient(0, yv(1.1, h), 0, yv(-1.4, h)); // chapa molhada junto da água
      mo.addColorStop(0, "rgba(14,6,5,0)"); mo.addColorStop(.5, "rgba(14,6,5,.55)"); mo.addColorStop(1, "rgba(10,4,4,.7)");
      x.fillStyle = mo; x.fillRect(0, yv(1.1, h), w, yv(-1.4, h) - yv(1.1, h));
      x.fillStyle = "rgba(222,226,228,.8)"; // marcas de calado (só traços, sem número)
      for (const xm of [7, 170, 322]) for (let y = 0; y <= 8; y += 1) x.fillRect(xm / 341 * w, yv(y + .4, h), y % 2 ? 5 : 10, 2);
    });
    // tinta do costado fosca (sem o mapa de brilho): com o sol atrás da câmera, o brilho largo do mapa lavava o azul em cinza-claro
    navio.add(new T.Mesh(g, new T.MeshStandardMaterial({ map: pintura, normalMap: acoN(22, 2), normalScale: new T.Vector2(.55, .55), roughness: .93, metalness: 0, side: T.DoubleSide })));
    // bulbo da proa (navio carregado: fica debaixo d'água)
    const bulbo = new T.Mesh(new T.SphereGeometry(1, 24, 14), new T.MeshStandardMaterial({ color: 0x8a2e22, roughness: .7, metalness: 0 }));
    bulbo.scale.set(13, 5.6, 5); bulbo.position.set(166, -7.5, 0); navio.add(bulbo);
    // convés vermelho-óxido, fosco e gasto, com as emendas das chapas
    const dp = [], di = [], du = [];
    for (let s = 0; s <= NS; s++) { const x = -165 + 332 * s / NS, hb = Math.max(hbJS(x), .35) * (1 + .1 * sm(110, 167, x)), tp = topo(x) - .05, xr = x + 9 * sm(120, 167, x) - 5 * sm(-152, -165, x); dp.push(xr, tp, -hb, xr, tp, hb); du.push(s / NS * 7, 0, s / NS * 7, 1); }
    for (let s = 0; s < NS; s++) { const a = s * 2; di.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const dg = new T.BufferGeometry(); dg.setAttribute("position", new T.Float32BufferAttribute(dp, 3)); dg.setAttribute("uv", new T.Float32BufferAttribute(du, 2)); dg.setIndex(di); dg.computeVertexNormals();
    const chapa = pinta(1024, 1024, (x, w, h) => {
      x.fillStyle = "#62342a"; x.fillRect(0, 0, w, h);
      const rnd = semente(5); for (let k = 0; k < 260; k++) { x.fillStyle = `rgba(${rnd() < .5 ? "40,16,12" : "150,104,88"},${.03 + rnd() * .06})`; x.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 90, 6 + rnd() * 40); }
      desgaste(x, w, h, 340, .12, .4);
      ferrugem(x, w, h, 256, (k) => { const r2 = semente(31); for (let q = 0; q < 90; q++) { const px = r2() * w, py = r2() * h, rr = 8 + r2() * 46; const g2 = k.createRadialGradient(px, py, 0, px, py, rr); g2.addColorStop(0, `rgba(0,0,0,${.12 + r2() * .35})`); g2.addColorStop(1, "rgba(0,0,0,0)"); k.fillStyle = g2; k.fillRect(px - rr, py - rr, rr * 2, rr * 2); } }, .7);
      x.strokeStyle = "rgba(24,9,7,.38)"; x.lineWidth = 2;
      for (let k = 0; k <= 10; k++) { x.beginPath(); x.moveTo(0, k * h / 10); x.lineTo(w, k * h / 10); x.stroke(); }
      for (let k = 0; k <= 4; k++) { x.beginPath(); x.moveTo(k * w / 4, 0); x.lineTo(k * w / 4, h); x.stroke(); }
    });
    chapa.wrapS = T.RepeatWrapping;
    navio.add(new T.Mesh(dg, new T.MeshStandardMaterial({ map: chapa, normalMap: acoN(3, 4), normalScale: new T.Vector2(.5, .5), roughnessMap: acoR(3, 4), roughness: 1, metalness: 0, side: T.DoubleSide })));
    // balaustrada dos dois bordos
    const lp = [];
    for (let s = 0; s < NS; s++) {
      const x0 = -148 + 310 * s / NS, x1 = -148 + 310 * (s + 1) / NS;
      for (const sg of [-1, 1]) {
        const z0 = sg * hbJS(x0) * (1 + .1 * sm(110, 167, x0)) * .99, z1 = sg * hbJS(x1) * (1 + .1 * sm(110, 167, x1)) * .99;
        lp.push(x0, topo(x0) + 1.2, z0, x1, topo(x1) + 1.2, z1, x0, topo(x0) + .6, z0, x1, topo(x1) + .6, z1);
        lp.push(x0, topo(x0), z0, x0, topo(x0) + 1.2, z0);
      }
    }
    const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(lp, 3));
    navio.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xb9bfc2, transparent: true, opacity: .55 })));
  })();

  const fosco = (cor, rug) => new T.MeshStandardMaterial({ color: cor, roughness: rug, metalness: 0 });
  const mats = {
    tubo: fosco(0xa9aeb0, .5), tuboV: fosco(0x6d7478, .55), branco: fosco(0xd9dcdb, .55), cinza: fosco(0x7f878b, .65),
    escuro: fosco(0x25292b, .7), amarelo: fosco(0xb8932f, .6), bote: fosco(0xc9521a, .5), oxido: fosco(0x5a3027, .85),
  };
  function inst(geo, mat, lista) { // lista: [x, y, z, sx, sy, sz, rx, ry, rz]
    const m = new T.InstancedMesh(geo, mat, lista.length), o = new T.Object3D();
    lista.forEach((l, k) => { o.position.set(l[0], l[1], l[2]); o.scale.set(l[3], l[4], l[5]); o.rotation.set(l[6] || 0, l[7] || 0, l[8] || 0); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    navio.add(m); return m;
  }
  const CIL = new T.CylinderGeometry(1, 1, 1, 12), CAIXA = new T.BoxGeometry(1, 1, 1);

  // peças repetidas vão em listas por material e viram poucas malhas instanciadas no fim (CI = cilindros, CX = caixas)
  const CI = {}, CX = {}, LN = [];
  for (const k in mats) { CI[k] = []; CX[k] = []; }
  const tx = (l, x, y, z, r, c) => l.push([x, y, z, r, c, r, 0, 0, Math.PI / 2]);  // tubo ao longo do navio
  const tz = (l, x, y, z, r, c) => l.push([x, y, z, r, c, r, Math.PI / 2, 0, 0]);  // tubo de bordo a bordo
  const ty = (l, x, y, z, r, c) => l.push([x, y + c / 2, z, r, c, r]);             // tubo em pé, a partir de y
  const cxa = (l, x, y, z, sx, sy, sz, ry) => l.push([x, y, z, sx, sy, sz, 0, ry || 0, 0]);
  const fio = (a, b) => LN.push(a[0], a[1], a[2], b[0], b[1], b[2]);               // corrimãos e cabos: linha fina, estável de longe
  const corrimao = (pts, y, alt) => { // balaustrada ao longo de uma linha quebrada [x, z]: 2 fios e um balaústre a cada 2 m
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      fio([a[0], y + alt, a[1]], [b[0], y + alt, b[1]]); fio([a[0], y + alt * .5, a[1]], [b[0], y + alt * .5, b[1]]);
      for (let q = 0; q <= n; q++) { const u = q / n, px = lerp(a[0], b[0], u), pz = lerp(a[1], b[1], u); fio([px, y, pz], [px, y + alt, pz]); }
    }
  };
  const valvula = (x, y, z) => { cxa(CX.tuboV, x, y, z, .85, .85, .85); ty(CI.tuboV, x, y + .4, z, .08, .75); ty(CI.amarelo, x, y + 1.12, z, .46, .07); }; // corpo, haste e volante
  const guincho = (x, y, z, ao) => { // guincho de amarração: base, tambor com flanges, redutor e motor. ao = 1: eixo ao longo do navio
    const eixo = ao ? tx : tz, dx = (d) => (ao ? d : 0), dz = (d) => (ao ? 0 : d);
    cxa(CX.cinza, x, y + .2, z, ao ? 5.6 : 2.6, .4, ao ? 2.6 : 5.6);
    eixo(CI.tuboV, x, y + 1.35, z, .72, 3.6);
    [-1.8, -.6, .6, 1.8].forEach((d) => eixo(CI.escuro, x + dx(d), y + 1.35, z + dz(d), 1.12, .12));
    cxa(CX.tuboV, x + dx(2.35), y + 1.15, z + dz(2.35), ao ? .9 : 1.5, 1.9, ao ? 1.5 : .9);
    eixo(CI.cinza, x + dx(-2.4), y + 1.35, z + dz(-2.4), .5, 1.1);
  };
  const cabeco = (x, y, z) => { cxa(CX.escuro, x, y + .1, z, 2.2, .2, .9); ty(CI.escuro, x - .6, y, z, .3, 1.05); ty(CI.escuro, x + .6, y, z, .3, 1.05); }; // par de cabeços

  (function conves() {
    const X0 = -108, X1 = 116, XM = (X0 + X1) / 2, LC = X1 - X0; // zona de carga
    // linhas de carga em dois feixes, com flanges a cada 12 m, sobre berços
    [-10, -7.5, -5, 3, 5.5, 8].forEach((z, k) => { const y = DK + 1 + (k % 3) * .35; tx(CI.tubo, XM, y, z, .42, LC); for (let x = X0 + 6; x < X1; x += 12) tx(CI.tuboV, x, y, z, .56, .22); });
    [-12.6, 10.6].forEach((z) => tx(CI.tuboV, XM, DK + .9, z, .2, LC)); // linhas finas (incêndio e espuma)
    for (let x = X0 + 4; x <= X1; x += 8) cxa(CX.cinza, x, DK + .45, -1, .5, .9, 22);
    // por tanque (a cada 21,5 m): ramal atravessado com válvulas, descida, domo de acesso com tampa, escotilha de limpeza, respiro
    for (let x = -96; x <= 100; x += 21.5) {
      tz(CI.tubo, x, DK + 2, 0, .38, 30);
      [-1, 1].forEach((sg) => {
        ty(CI.tubo, x, DK, sg * 15, .38, 2); valvula(x, DK + 2, sg * 11.6);
        ty(CI.cinza, x + 4, DK, sg * 16, 1.15, .9); ty(CI.tuboV, x + 4, DK + .9, sg * 16, 1.3, .12);
        ty(CI.cinza, x - 6, DK, sg * 22, .55, .5);
        ty(CI.tubo, x + 9, DK, sg * 19, .14, 2.6); ty(CI.tuboV, x + 9, DK + 2.6, sg * 19, .3, .35);
      });
    }
    // tomadas de carga (manifold) a meia-nau: 4 coletores de bordo a bordo; em cada ponta, válvula, redutor, flange cego e apoio; bandeja embaixo
    [-6, -2.5, 1, 4.5].forEach((x) => {
      tz(CI.tubo, x, DK + 2.5, 0, .5, 53);
      [-1, 1].forEach((sg) => { valvula(x, DK + 2.5, sg * 21.5); tz(CI.tuboV, x, DK + 2.5, sg * 24.3, .64, .9); tz(CI.escuro, x, DK + 2.5, sg * 26.6, .74, .16); ty(CI.cinza, x, DK, sg * 23, .22, 2.3); });
    });
    [-1, 1].forEach((sg) => { cxa(CX.cinza, -.75, DK + .35, sg * 25.6, 15.5, .7, 5.6); cxa(CX.escuro, -.75, DK + .72, sg * 25.6, 14.9, .05, 5); });
    // passarela da proa à popa por cima dos tubos: piso, pernas e corrimão dos dois lados
    const PY = DK + 3.5, PZ = .9, PA = X0 - 4, PB = X1 + 8;
    cxa(CX.cinza, (PA + PB) / 2, PY, PZ, PB - PA, .14, 1.8);
    for (let x = PA + 3; x < PB; x += 9) [-1, 1].forEach((sg) => cxa(CX.cinza, x, DK + 1.75, PZ + sg * .8, .14, 3.5, .14));
    [-1, 1].forEach((sg) => corrimao([[PA, PZ + sg * .88], [PB, PZ + sg * .88]], PY, 1.1));
    // guindastes de mangote, um por bordo, com a lança arriada para a proa
    [-1, 1].forEach((sg) => {
      const x = -14, z = sg * 21;
      ty(CI.branco, x, DK, z, 1, 11); ty(CI.tuboV, x, DK + 11, z, 1.45, .5); cxa(CX.branco, x - .3, DK + 12.8, z, 2.8, 2.6, 2.6); cxa(CX.escuro, x + 1.12, DK + 13.1, z, .06, 1, 1.9);
      CX.amarelo.push([x + 11.2, DK + 14.6, z, 21, .55, .7, 0, 0, .09]); CX.amarelo.push([x + 4.5, DK + 13.5, z, 7.5, .25, .3, 0, 0, .33]);
      cxa(CX.escuro, x + 21.4, DK + 13.4, z, .5, .8, .4); fio([x + 21.4, DK + 15.5, z], [x + 21.4, DK + 13.8, z]); fio([x - 1.4, DK + 14.6, z], [x + 21, DK + 15.6, z]);
    });
    // amarração: guinchos no convés principal e cabeços na borda
    [-72, 62].forEach((x) => [-1, 1].forEach((sg) => guincho(x, DK, sg * 21, 1)));
    [-98, -44, 22, 92].forEach((x) => [-1, 1].forEach((sg) => cabeco(x, DK, sg * (hbJS(x) - 1.6))));
    // castelo de proa: quebra-mar em V, molinetes das âncoras, guinchos, cabeços, âncoras nos escovéns, mastro de proa
    [-1, 1].forEach((sg) => {
      CX.cinza.push([112, DK + 1.1, sg * 13, .25, 2.2, 28, 0, -sg * .42, 0]);
      guincho(147, topo(147), sg * 7.5, 0); guincho(136, topo(136), sg * 13, 1); cabeco(156, topo(156), sg * 6); cabeco(128, topo(128), sg * (hbJS(128) - 1.8));
      CX.escuro.push([155, DK - 2.5, sg * hbJS(155) * 1.07, 3.6, 2.6, .8, 0, -sg * .5, 0]);
      fio([152, topo(152) + 15, 0], [144, topo(144), sg * 9]);
    });
    ty(CI.branco, 152, topo(152), 0, .32, 15); cxa(CX.branco, 152, topo(152) + 11.5, 0, .25, .25, 5); cxa(CX.cinza, 152, topo(152) + 15.2, 0, .5, .4, .5);
  })();

  // ---------- superestrutura à popa: casario de 5 conveses, mais um convés menor e o passadiço com asas; casa de máquinas com chaminé lisa
  (function superestrutura() {
    const X0 = -148, X1 = -116, ZC = 20, AL = 15, XC = (X0 + X1) / 2, rnd = semente(77);
    // parede pintada uma vez: janelas de 0,65 × 0,8 m, uma por camarote, com vãos sem janela e portas; emendas de chapa, sujeira e escorridos
    const parede = (larg, nd, opc) => pinta(1024, 512, (x, w, h) => {
      const mx = w / larg, my = h / (nd * 3);
      x.fillStyle = "#e4e6e3"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "rgba(60,70,75,.11)"; x.lineWidth = 1;
      for (let m = 2.4; m < larg; m += 2.4) { x.beginPath(); x.moveTo(m * mx, 0); x.lineTo(m * mx, h); x.stroke(); }
      for (let k = 0; k < nd; k++) {
        const yb = h - k * 3 * my; // piso deste convés
        let g = x.createLinearGradient(0, yb - 3 * my, 0, yb);
        g.addColorStop(0, "rgba(40,50,60,.18)"); g.addColorStop(.12, "rgba(40,50,60,0)"); g.addColorStop(.8, "rgba(90,80,60,0)"); g.addColorStop(1, "rgba(90,80,60,.13)");
        x.fillStyle = g; x.fillRect(0, yb - 3 * my, w, 3 * my);
        if (k < (opc.cego || 0)) continue; // conveses de baixo virados para a carga: sem janela
        for (let m = 1.7 + rnd() * .8; m < larg - 1.2; m += 2.6 + rnd() * 1.4) {
          if (opc.vao && m > opc.vao[0] && m < opc.vao[1]) continue; // caixa de escada
          if (rnd() < .12) continue;
          const porta = rnd() < (opc.portas || 0), lw = (porta ? .8 : .65) * mx, lh = (porta ? 2 : .8) * my, x0 = m * mx, y0 = yb - (porta ? 2.05 : 1.95) * my;
          const e = 12 + rnd() * 50; g = x.createLinearGradient(0, y0 + lh, 0, y0 + lh + e);
          g.addColorStop(0, rnd() < .3 ? "rgba(125,72,40,.32)" : "rgba(70,78,82,.22)"); g.addColorStop(1, "rgba(70,78,82,0)");
          x.fillStyle = g; x.fillRect(x0 + rnd() * lw * .7, y0 + lh, 2 + rnd() * 3, e);
          x.fillStyle = "#8d979b"; x.fillRect(x0 - 2, y0 - 2, lw + 4, lh + 4);
          if (porta) { x.fillStyle = "#cdd1cf"; x.fillRect(x0, y0, lw, lh); x.fillStyle = "#22313c"; x.fillRect(x0 + lw * .3, y0 + lh * .14, lw * .4, lh * .17); }
          else { g = x.createLinearGradient(0, y0, 0, y0 + lh); g.addColorStop(0, "#7a95aa"); g.addColorStop(.45, "#2b3d4b"); g.addColorStop(1, "#16222b"); x.fillStyle = g; x.fillRect(x0, y0, lw, lh); }
        }
      }
    });
    const mat = (t) => new T.MeshStandardMaterial({ map: t, roughness: .6, metalness: 0 });
    const corte = (t, rx, ry, ox, oy) => { const c = t.clone(); c.repeat.set(rx, ry); c.offset.set(ox, oy); c.needsUpdate = true; return c; };
    const tFrente = parede(ZC * 2, 5, { cego: 1, vao: [17, 22] }), tRe = parede(ZC * 2, 5, { vao: [5, 9], portas: .12 }), tLado = parede(X1 - X0, 5, { vao: [12, 15], portas: .14 });
    const caixa = (x, y, z, sx, sy, sz, m) => { const o = new T.Mesh(new T.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); navio.add(o); return o; };
    caixa(XC, DK + AL / 2, 0, X1 - X0, AL, ZC * 2, [mat(tFrente), mat(tRe), mats.branco, mats.branco, mat(tLado), mat(tLado)]);
    // 6º convés, menor
    const mF6 = mat(corte(tFrente, .8, .2, .1, .6)), mL6 = mat(corte(tLado, .875, .2, .06, .6));
    caixa(XC, DK + AL + 1.5, 0, 28, 3, 32, [mF6, mF6, mats.branco, mats.branco, mL6, mL6]);
    // beiradas dos conveses (corredores externos) com balaustrada
    for (let k = 1; k <= 5; k++) {
      const y = DK + k * 3, a = X0 - 2.6, b = X1 + (k === 5 ? 1.2 : .5), z = ZC + 1.5;
      cxa(CX.branco, (a + b) / 2, y, 0, b - a, .2, z * 2);
      corrimao([[b, -z], [b, z], [a, z], [a, -z], [b, -z]], y + .1, 1.05);
      CX.cinza.push([X0 - 1.3, y - 1.5, (k % 2 ? 4 : -4), 1, .12, 4.4, (k % 2 ? 1 : -1) * .75, 0, 0]); // escadas externas à ré
    }
    // passadiço: faixa de janelas grandes e escuras, teto, asas até a borda com mureta e mão-francesa
    const tBanda = pinta(1024, 128, (x, w, h) => {
      x.fillStyle = "#e4e6e3"; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, h * .2, 0, h * .7); g.addColorStop(0, "#8aa5ba"); g.addColorStop(.5, "#2a3b48"); g.addColorStop(1, "#141e26");
      for (let k = 0, lw = w / 16; k < 16; k++) { x.fillStyle = "#8d979b"; x.fillRect(k * lw + 3, h * .2 - 2, lw - 6, h * .5 + 4); x.fillStyle = g; x.fillRect(k * lw + 5, h * .2, lw - 10, h * .5); }
      x.fillStyle = "rgba(40,50,60,.16)"; x.fillRect(0, 0, w, 6);
    });
    const PYB = DK + AL + 3, mB = mat(tBanda), mBL = mat(corte(tBanda, .46, 1, 0, 0));
    caixa(-125.5, PYB + 1.8, 0, 12, 3.6, 26, [mB, mB, mats.branco, mats.branco, mBL, mBL]);
    cxa(CX.branco, -125.5, PYB + 3.75, 0, 13.4, .3, 27.4);
    corrimao([[-119.2, -13.3], [-119.2, 13.3], [-131.8, 13.3], [-131.8, -13.3], [-119.2, -13.3]], PYB + 3.9, 1);
    [-1, 1].forEach((sg) => {
      cxa(CX.branco, -125.5, PYB - .15, sg * 21.5, 5, .3, 17);
      cxa(CX.branco, -123.05, PYB + .6, sg * 21.5, .12, 1.2, 17); cxa(CX.branco, -127.95, PYB + .6, sg * 21.5, .12, 1.2, 17); cxa(CX.branco, -125.5, PYB + .6, sg * 29.95, 5, 1.2, .12);
      cxa(CX.cinza, -124.6, PYB + .75, sg * 28.4, .9, 1.5, .8);
      [-127.2, -123.8].forEach((x) => CX.branco.push([x, PYB - 1.6, sg * 24.6, .3, .3, 9, -sg * .31, 0, 0]));
      // balsas salva-vidas em berço e cúpulas de satélite no teto
      [-140, -137.6, -135.2].forEach((x) => tx(CI.branco, x, DK + AL + .75, sg * 18.6, .42, 1.5));
      ty(CI.branco, -128.5, PYB + 3.9, sg * 8, .25, 1.2);
      const d = new T.Mesh(new T.SphereGeometry(1.15, 14, 10), mats.branco); d.position.set(-128.5, PYB + 5.9, sg * 8); navio.add(d);
    });
    // mastro do radar: coluna, verga, plataforma, estais e duas antenas que giram
    ty(CI.branco, -124, PYB + 3.9, 0, .42, 11); cxa(CX.branco, -124, PYB + 12.2, 0, .3, .3, 8); cxa(CX.branco, -123.3, PYB + 8.6, 0, 2.4, .15, 3.2); ty(CI.branco, -124, PYB + 14.9, 0, .1, 3);
    [-1, 1].forEach((sg) => { fio([-124, PYB + 14.5, 0], [-130.5, PYB + 3.9, sg * 9]); fio([-124, PYB + 12.2, sg * 4], [-124, PYB + 10, sg * 4]); });
    [[3.8, PYB + 9.1, -122.8, 2.6], [2.6, PYB + 15.1, -124, 3.4]].forEach((a) => {
      const g = new T.Mesh(new T.BoxGeometry(.3, .32, a[0]), mats.branco); g.position.set(a[2], a[1], 0); navio.add(g); F.push((t) => { g.rotation.y = t * a[3]; });
    });
    // casa baixa de popa, casa de máquinas com venezianas e chaminé LISA: uma cor só, sem faixa, sem marca (só a fuligem natural da boca)
    cxa(CX.branco, -156.5, DK + 1.6, 0, 17, 3.2, 26);
    cxa(CX.branco, -155, DK + 7, 0, 12, 14, 16);
    [-1, 1].forEach((sg) => { cxa(CX.escuro, -155, DK + 9.5, sg * 8.03, 6, 2.4, .1); cxa(CX.escuro, -155, DK + 5, sg * 8.03, 3, 1.6, .1); ty(CI.branco, -151, DK, sg * 15.8, .6, 2.2); ty(CI.branco, -151, DK + 2.2, sg * 15.8, 1, .5); guincho(-159.5, DK, sg * 16, 1); cabeco(-163, DK, sg * 14.5); });
    const tCham = pinta(256, 256, (x, w, h) => {
      x.fillStyle = "#dad9d1"; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 0, 0, h * .3); g.addColorStop(0, "rgba(38,38,38,.5)"); g.addColorStop(1, "rgba(38,38,38,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h * .3);
      for (let k = 0; k < 26; k++) { x.fillStyle = "rgba(60,60,58," + (.03 + rnd() * .05) + ")"; x.fillRect(rnd() * w, 0, 2 + rnd() * 5, h * (.3 + rnd() * .6)); }
    });
    const ch = new T.Mesh(new T.CylinderGeometry(1, 1.06, 1, 28), [mat(tCham), mats.escuro, mats.branco]);
    ch.scale.set(5, 13, 6.4); ch.position.set(-155, DK + 20.3, 0); ch.rotation.z = .1; navio.add(ch);
    [-1.6, 0, 1.6].forEach((dz) => CI.escuro.push([-155.9, DK + 27.4, dz, .5, 2.2, .5, 0, 0, .1]));
    // baleeira de queda livre laranja a boreste da casa de máquinas, na rampa inclinada para a popa
    const BZ = 11, TH = .5;
    const b = new T.Mesh(new T.CapsuleGeometry(1.55, 7.6, 5, 14), mats.bote); b.position.set(-160, DK + 10.6, BZ); b.rotation.z = TH - Math.PI / 2; navio.add(b);
    CX.bote.push([-156.6, DK + 13.6, BZ, 1.7, 1, 1.7, 0, 0, TH]); CX.escuro.push([-155.9, DK + 13.75, BZ, .1, .5, 1.2, 0, 0, TH]);
    [-1.1, 1.1].forEach((dz) => {
      CX.cinza.push([-159.2, DK + 9, BZ + dz, 12.4, .25, .3, 0, 0, TH]);
      cxa(CX.cinza, -154.3, DK + 7.45, BZ + dz * 1.2, .3, 8.5, .3); cxa(CX.cinza, -163.8, DK + 4.8, BZ + dz * 1.2, .3, 3.2, .3);
      fio([-154.3, DK + 3.2, BZ + dz * 1.2], [-163.8, DK + 6.4, BZ + dz * 1.2]);
    });
    cxa(CX.cinza, -153.6, DK + 12.2, BZ, 2.2, .12, 3.4); corrimao([[-152.5, BZ - 1.7], [-152.5, BZ + 1.7]], DK + 12.26, 1);
    // guindaste de provisões no 5º convés, a bombordo
    ty(CI.branco, -144, DK + AL, -17.5, .35, 4.2); CX.amarelo.push([-140.4, DK + AL + 4.5, -17.5, 8, .3, .35, 0, 0, .12]); fio([-136.5, DK + AL + 4.9, -17.5], [-136.5, DK + AL + 2.4, -17.5]);
  })();

  for (const k in mats) { if (CI[k].length) inst(CIL, mats[k], CI[k]); if (CX[k].length) inst(CAIXA, mats[k], CX[k]); }
  navio.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(LN, 3)), new T.LineBasicMaterial({ color: 0xc9cfd1, transparent: true, opacity: .62 })));
  navio.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // ---------- luz: sol direto com sombra, preso ao navio, e uma luz de céu do lado da câmera, que só acende onde a câmera olha para o sol
  // (capa e fecho): ali as faces viradas para nós estão na sombra, e sem ela o navio sairia escuro contra a luz
  const solL = new T.DirectionalLight(0xffe9c8, 4.6);
  solL.castShadow = true; solL.shadow.mapSize.set(2048, 2048);
  Object.assign(solL.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 1, far: 1400 });
  solL.shadow.bias = -.0004; solL.shadow.normalBias = .35; solL.shadow.radius = 2;
  navio.add(solL); navio.add(solL.target); solL.target.position.set(-20, DK, 0);
  const fillL = new T.DirectionalLight(0xe6efff, 0);
  navio.add(fillL); navio.add(fillL.target); fillL.target.position.set(0, DK, 0);
  cena.fog.color.setRGB(.56, .70, .83);
  let solAz = NaN, solSombra = NaN;
  function poeSol(az) { // gira o sol, a foto do céu e a luz do ambiente juntos; a sombra só é refeita a cada 3° (ou quando o sol para)
    if (Math.abs(az - solAz) < .02) { if (solSombra !== solAz) { solSombra = solAz; R.shadowMap.needsUpdate = true; } return; }
    solAz = az; const a = az * Math.PI / 180, c = Math.cos(SOL_EL);
    SOL.set(c * Math.cos(a), Math.sin(SOL_EL), c * Math.sin(a));
    uCeu.uGiro.value = SOL_U - az / 360;
    cena.environmentRotation.y = (AZ0 - az) * Math.PI / 180;
    solL.position.copy(SOL).multiplyScalar(600).add(solL.target.position);
    if (!(Math.abs(az - solSombra) < (trip < 1 ? 10 : 3))) { solSombra = az; R.shadowMap.needsUpdate = true; } // na viagem, a cada 10° (o sol pode girar 110° entre bombordo e boreste)
  }

  // ---------- uma pose por slide. p = câmera, t = para onde olha, ox/oy = onde esse ponto cai na tela (a partir do centro, em px de 1280 × 720),
  // sol = azimute do sol (sem o campo: −125°, luz de 3/4 em bombordo; 125° é o espelho, para as poses por boreste), fill = luz de céu do lado da câmera
  const POSE = {
    capa: { p: [413, 9, 172], t: [10, 16, 0], fov: 32, ox: 273, oy: 155, fog: 1 / 15000, sol: -150, fill: 1.9, exp: 1, azul: 1 },
    faixa: { p: [-143, 82, -969], t: [0, 10, 0], fov: 26, ox: -150, oy: 262, fog: 1 / 16000 },
    largo: { p: [479, 16, -798], t: [0, 14, 0], fov: 26, ox: 335, oy: 150 },
    q4: { p: [477, 34, 686], t: [-10, 14, 0], fov: 26, ox: -311, oy: 222, sol: 125 }, // 4, 6, 9 e 11: por boreste, com o sol espelhado (125°): o navio vai para a direita e a esteira sai pela esquerda, longe da tela de exemplo
    q5: { p: [-508, 48, -615], t: [-10, 14, 0], fov: 26, ox: -265, oy: 225 },
    q6: { p: [333, 90, 809], t: [-10, 12, 0], fov: 26, ox: -295, oy: 232, fog: 1 / 16000, sol: 125 },
    lado: { p: [0, 26, -864], t: [0, 15, 0], fov: 26, ox: -260, oy: 235 },
    q8: { p: [771, 30, -202], t: [0, 14, 0], fov: 26, ox: -260, oy: 230 },
    q9: { p: [230, 22, 890], t: [0, 14, 0], fov: 26, ox: -290, oy: 235, sol: 125 },
    dist: { p: [798, 40, -1223], t: [0, 12, 0], fov: 26, ox: -270, oy: 228 },
    q11: { p: [660, 60, 560], t: [0, 12, 0], fov: 26, ox: -290, oy: 230, sol: 125 },
    q12: { p: [-177, 60, -884], t: [0, 12, 0], fov: 26, ox: -260, oy: 235 },
    esteira: { p: [-526, 40, -713], t: [-30, 12, 0], fov: 26, ox: -150, oy: 228 },
    longe: { p: [810, 150, -1277], t: [0, 10, 0], fov: 26, ox: -250, oy: 220, fog: 1 / 16000 },
    proa: { p: [641, 36, -871], t: [-10, 16, 0], fov: 26, ox: 0, oy: 240 },
    fecho: { p: [-430, 50, 250], t: [-20, 12, 0], fov: 42, ox: 400, oy: 114, fog: 1 / 15000, sol: -25, fill: 1.8, exp: 1, azul: 1 },
  };
  const EXP0 = .74; // exposição do navio nos slides do meio: com 1 o sol de frente lavava o casco (azul virava cinza-claro)
  // [pose, véu geral, véu da metade do texto (capa e fecho)]
  const CENAS = [["capa", 0, 1], ["faixa", .07, 0], ["largo", .07, .85], ["q4", .07, 0], ["q5", .07, 0], ["q6", .07, 0], ["lado", .07, 0], ["q8", .07, 0],
    ["q9", .07, 0], ["dist", .07, 0], ["q11", .07, 0], ["q12", .07, 0], ["esteira", .07, 0], ["longe", .07, 0], ["proa", .12, 0], ["fecho", 0, 1]];
  const veu2 = document.createElement("div"); veu2.id = "veu2"; veu.after(veu2); m3d.prepend(cv);

  // ---------- estados prontos de antemão: na troca de slide nada é criado, só números mudam
  const novo = () => ({ p: new T.Vector3(), t: new T.Vector3(), fov: 0, ox: 0, oy: 0, fog: 0, sol: 0, fill: 0, exp: 1, azul: 0 });
  const copia = (a, b) => { a.p.copy(b.p); a.t.copy(b.t); a.fov = b.fov; a.ox = b.ox; a.oy = b.oy; a.fog = b.fog; a.sol = b.sol; a.fill = b.fill; a.exp = b.exp; a.azul = b.azul; };
  const EST = CENAS.map((c) => { const q = POSE[c[0]], s = novo(); s.p.fromArray(q.p); s.t.fromArray(q.t); s.fov = q.fov; s.ox = q.ox; s.oy = q.oy; s.fog = q.fog || 1 / 14000; s.sol = q.sol === undefined ? AZ0 : q.sol; s.fill = q.fill || 0; s.exp = q.exp || EXP0; s.azul = q.azul || 0; return s; });
  const de = novo(), cur = novo(); copia(cur, EST[0]); copia(de, EST[0]);
  let para = EST[0], idx = 0, salto = 0, dSol = 0, trip = 1, dur = 2.6;
  function mistura(e) {
    const a = de, b = para;
    if (e >= 1) { copia(cur, b); return; }
    cur.p.lerpVectors(a.p, b.p, e); cur.p.y = Math.exp(lerp(Math.log(a.p.y), Math.log(b.p.y), e)) + Math.sin(Math.PI * e) * Math.min(salto * .1, 600);
    cur.t.lerpVectors(a.t, b.t, e); cur.fov = lerp(a.fov, b.fov, e); cur.ox = lerp(a.ox, b.ox, e); cur.oy = lerp(a.oy, b.oy, e);
    cur.fog = Math.exp(lerp(Math.log(a.fog), Math.log(b.fog), e)); cur.sol = a.sol + dSol * e; cur.fill = lerp(a.fill, b.fill, e); cur.exp = lerp(a.exp, b.exp, e); cur.azul = lerp(a.azul, b.azul, e);
  }

  // ---------- qualidade: primeiro saem efeitos, só depois pixels, e nunca abaixo de 80% da resolução real da tela
  // 3 = 100% com tudo · 2 = 100% sem as ondinhas finas e as faíscas · 1 = 90% · 0 = 80% e mar mais simples
  const NIVEIS = [{ k: .8, q: 0 }, { k: .9, q: 1 }, { k: 1, q: 1 }, { k: 1, q: 2 }];
  let nivel = celular ? 1 : 3, prFixo = 0, nivelFixo = false, pr = 1, meio = false, ms = 0;
  function fit() {
    const n = NIVEIS[nivel], real = Math.min(innerWidth / W, innerHeight / H) * (devicePixelRatio || 1);
    pr = prFixo || Math.min(Math.max(.5, real * n.k), celular ? 1.25 : 3); // no computador o teto (3) só morde acima de 3,75 de resolução real: nunca abaixo de 80%
    R.setPixelRatio(pr); R.setSize(W, H, false); marMat.uniforms.uQ.value = n.q;
  }

  let relogio = 0, quadros = 0, rodando = false, ligado = true, pronto = false, raf = 0, t0 = 0;
  const tmpP = new T.Vector3(), _v = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function desenha() {
    const tt = relogio, d = cur.p.distanceTo(cur.t), A = d * (lento.matches ? .007 : .012);
    poeSol(cur.sol);
    tmpP.copy(cur.p).add(_v.set(Math.sin(tt * .11) * A, Math.sin(tt * .083) * A * .2, Math.cos(tt * .097) * A)); if (tmpP.y < 4) tmpP.y = 4;
    cam.position.copy(tmpP); cam.up.copy(up); cam.fov = cur.fov; cam.lookAt(cur.t); cam.setViewOffset(W, H, -cur.ox, -cur.oy, W, H); cam.updateProjectionMatrix();
    ceu.position.copy(cam.position);
    navio.position.y = Math.sin(tt * .5) * .25; navio.rotation.x = Math.sin(tt * .37) * .006; navio.rotation.z = Math.sin(tt * .29 + 1) * .003;
    for (let k = 0; k < F.length; k++) F[k](tt);
    fillL.intensity = cur.fill; fillL.position.set(tmpP.x, tmpP.y + 140, tmpP.z); R.toneMappingExposure = cur.exp; uCeu.uAzul.value = cur.azul;
    const u = marMat.uniforms, cl = Math.hypot(tmpP.x, tmpP.z) || 1;
    u.uT.value = tt; u.uFlow.value = tt * 6.4; u.uCam.value.copy(tmpP); u.uFogK.value = cur.fog;
    u.uLado.value = .35 + .65 * Math.max(0, (tmpP.x * SOL.x + tmpP.z * SOL.z) / (cl * Math.hypot(SOL.x, SOL.z))); // o costado que vemos está ao sol ou na sombra?
    uCeu.uNuvU.value = tt * .00014; // as nuvens andam devagar
    cena.fog.density = Math.sqrt(cur.fog / Math.max(tmpP.length(), 50));
    R.render(cena, cam); quadros++;
  }

  // fora da viagem, mede janelas de 2 s: solto, se não segura 44, desce um nível; no nível 0, trava em 30 (ritmo firme). Não sobe mais.
  // (medido aqui, Intel HD 6000 em 1920 × 1080: solto dá 60 no nível 0, 50 no 1 e 37 no 3; preso em 30 qualquer tropeço caía abaixo de 30)
  let jT = 0, jN = 0, vT = 0, vN = 0;
  function adapta(dt) {
    if (prFixo || nivelFixo) { jT = jN = 0; return; }
    jT += dt; jN++;
    if (jT < 2) return;
    const fps = jN / jT; jT = jN = 0;
    if (fps < (meio ? 27.5 : nivel ? 44 : 33)) { if (nivel > 0) { nivel--; fit(); } else meio = true; } // no nível 0 só prende em 30 se nem solto passa de 33: preso, qualquer tropeço caía abaixo de 30
  }
  function loop(agora) {
    raf = requestAnimationFrame(loop);
    const bruto = (agora - t0) / 1000;
    if (meio && bruto < .0285) return; // ritmo de 30: pula o quadro do meio
    t0 = agora; const dt = Math.min(Math.max(bruto, 0), .1);
    relogio += dt * (lento.matches ? .4 : 1);
    if (trip < 1) {
      trip = Math.min(1, trip + dt / (dur * (lento.matches ? 1.6 : 1))); mistura(ease(trip)); vT += dt; vN++;
      if (trip >= 1) { if (!prFixo && !nivelFixo && nivel > 0 && vT > 1 && vN / vT < (meio ? 24 : 36)) { nivel--; fit(); } vT = vN = jT = jN = 0; } // viagem engasgou: desce um nível
    } else adapta(dt);
    desenha();
  }
  function start() { if (rodando || !ligado || !pronto || document.hidden) return; rodando = true; t0 = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { rodando = false; cancelAnimationFrame(raf); }
  function go(n, pula) {
    n = Math.max(0, Math.min(CENAS.length - 1, n | 0));
    copia(de, cur); para = EST[n]; idx = n;
    salto = de.p.distanceTo(para.p); dSol = ((para.sol - de.sol + 540) % 360) - 180;
    dur = salto > 3000 ? 3.4 : 2.6; trip = pula ? 1 : 0; vT = vN = 0;
    if (pula) mistura(1);
    veu.style.opacity = CENAS[n][1]; veu2.style.opacity = CENAS[n][2];
    if (!rodando && pronto && ligado) desenha();
    start();
  }
  function liga(on) {
    ligado = on; raiz.classList.toggle("com3d", on); raiz.dataset["3d"] = on ? "com" : "desligado";
    if (on) { go(i, true); start(); } else stop();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
  addEventListener("resize", () => { fit(); if (!rodando && pronto && ligado) desenha(); });
  addEventListener("keydown", (e) => { if ((e.key === "l" || e.key === "L") && !e.metaKey && !e.ctrlKey && !e.altKey && pronto) liga(!ligado); });

  window.__deck = {
    go, get idx() { return idx; }, get trip() { return trip; }, get frames() { return quadros; }, get running() { return rodando; },
    get pr() { return pr; }, get nivel() { return nivel; }, get ms() { return +ms.toFixed(1); }, get meio() { return meio; }, set meio(v) { meio = !!v; }, // o setter é só para medir
    get cam() { return cam.position.toArray().map((v) => +v.toFixed(1)); },
    fixaPR(v) { prFixo = v || 0; if (prFixo) nivel = 3; fit(); },
    fixaNivel(n) { nivelFixo = n !== undefined && n !== null; if (nivelFixo) nivel = Math.max(0, Math.min(3, n)); fit(); },
    renderer: R, liga, POSE, CENAS,
    proj(v) { const q = new T.Vector3(v[0], v[1], v[2]).applyMatrix4(navio.matrixWorld).project(cam); return [(q.x + 1) * W / 2, (1 - q.y) * H / 2]; }, // só para medir: ponto do navio → px da tela
  };

  // ---------- partida: compila tudo antes do 1º quadro, aquece a placa na pose mais pesada e mede 2 quadros para escolher o nível
  fit(); copia(cur, EST[13]);
  const fim = () => {
    desenha(); // sobe texturas, geometria e sombra para a placa
    const px = new Uint8Array(4), a0 = performance.now();
    desenha(); desenha(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // o readPixels espera a placa terminar
    ms = (performance.now() - a0) / 2; quadros = 0;
    if (!celular) nivel = ms <= 16 ? 3 : ms <= 24 ? 2 : ms <= 40 ? 1 : 0; // este Mac mede 28 a 33 ms no nível 3: entra no 1 (90%), que anda solto a ~50
    meio = false; fit();
    pronto = true;
    const show0 = window.show; window.show = function (n) { show0(n); go(i); };
    liga(true);
  };
  const paralelo = gl.getExtension("KHR_parallel_shader_compile") && R.compileAsync;
  (paralelo ? R.compileAsync(cena, cam) : Promise.resolve(R.compile(cena, cam))).then(fim).catch(falhou);
}
})();
