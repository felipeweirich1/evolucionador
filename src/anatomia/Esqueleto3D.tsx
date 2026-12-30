// Navegador anatômico 3D (Three.js). Esqueleto estilizado montado com primitivas:
// leve (sem download de malha), clicável por região. Carregado sob demanda.
import { onCleanup, onMount } from "solid-js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

interface Props {
  /** Regiões que têm modelos (ganham brilho). */
  ativas: Set<string>;
  selecionada: string | null;
  selecionar: (regiao: string) => void;
  pairar: (regiao: string | null) => void;
}

type Peca = { regiao: string; malha: THREE.Mesh };

const OSSO = new THREE.Color("#d9d3c4");
const BRILHO = new THREE.Color("#2dd4bf");

function montarEsqueleto(): { grupo: THREE.Group; pecas: Peca[] } {
  const grupo = new THREE.Group();
  const pecas: Peca[] = [];
  const material = () => new THREE.MeshStandardMaterial({ color: OSSO, roughness: 0.55, metalness: 0.05, emissive: BRILHO, emissiveIntensity: 0 });

  const adicionar = (regiao: string, geo: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, material());
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.userData.regiao = regiao;
    grupo.add(m);
    pecas.push({ regiao, malha: m });
  };
  /** Osso longo entre dois pontos: diáfise fina e epífises alargadas (perfil torneado). */
  const longo = (regiao: string, a: THREE.Vector3, b: THREE.Vector3, raio: number, proximal = 1.7, distal = 1.7) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const comp = dir.length();
    const perfil: THREE.Vector2[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const alarga = 1 + (proximal - 1) * Math.exp(-((t / 0.13) ** 2)) + (distal - 1) * Math.exp(-(((1 - t) / 0.13) ** 2));
      const ponta = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(t, 1 - t) / 0.035) ** 2));
      perfil.push(new THREE.Vector2(raio * alarga * ponta, (t - 0.5) * comp));
    }
    const m = new THREE.Mesh(new THREE.LatheGeometry(perfil, 20), material());
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.userData.regiao = regiao;
    grupo.add(m);
    pecas.push({ regiao, malha: m });
  };
  const curva = (regiao: string, pts: THREE.Vector3[], raio: number, fechada = false) =>
    adicionar(regiao, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, fechada), 48, raio, 10, fechada), [0, 0, 0]);
  const elipse = (regiao: string, pos: [number, number, number], esc: [number, number, number], rot: [number, number, number] = [0, 0, 0]) =>
    adicionar(regiao, new THREE.SphereGeometry(1, 28, 20).scale(...esc), pos, rot);
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

  // Crânio, face e mandíbula
  elipse("geral", [0, 7.42, -0.04], [0.36, 0.4, 0.45]);
  elipse("geral", [0, 7.14, 0.2], [0.24, 0.24, 0.2]);
  curva("geral", [v(-0.27, 7.12, 0.02), v(-0.21, 6.88, 0.16), v(0, 6.82, 0.38), v(0.21, 6.88, 0.16), v(0.27, 7.12, 0.02)], 0.055);
  for (const s of [-1, 1]) {
    const orbita = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), new THREE.MeshStandardMaterial({ color: "#0b1016", roughness: 1 }));
    orbita.position.set(s * 0.115, 7.24, 0.345);
    orbita.userData.regiao = "geral";
    grupo.add(orbita);
  }

  // Coluna: corpos vertebrais com lordoses e cifose, e processos espinhosos
  const eixo = new THREE.CatmullRomCurve3([v(0, 6.92, -0.1), v(0, 6.6, -0.02), v(0, 6.3, -0.1), v(0, 5.5, -0.3), v(0, 4.8, -0.16), v(0, 4.35, 0), v(0, 3.98, -0.12)]);
  for (let i = 0; i < 24; i++) {
    const c = eixo.getPointAt(i / 23);
    const r = 0.075 + i * 0.0036;
    const regiao = i < 7 ? "coluna-cervical" : "coluna";
    adicionar(regiao, new THREE.CylinderGeometry(r, r * 1.06, 0.088, 18), [c.x, c.y, c.z]);
    elipse(regiao, [0, c.y - 0.03, c.z - r - 0.07], [0.022, 0.03, 0.09], [-0.45, 0, 0]);
    elipse(regiao, [0, c.y, c.z - r * 0.7], [r + 0.07, 0.022, 0.03]);
  }

  // Caixa torácica
  for (let i = 0; i < 10; i++) {
    const y = 6.12 - i * 0.165;
    const l = 0.36 + Math.sin(((i + 1.2) / 11) * Math.PI * 0.72) * 0.3;
    const flutuante = i > 7;
    for (const s of [-1, 1])
      curva(
        "geral",
        [v(s * 0.08, y, -0.26), v(s * l * 0.72, y - 0.02, -0.36), v(s * l, y - 0.16, -0.02), ...(flutuante ? [] : [v(s * l * 0.74, y - 0.3, 0.3), v(s * 0.08, y - 0.22 + i * 0.025, 0.42)])],
        0.026,
      );
  }
  elipse("geral", [0, 5.6, 0.43], [0.075, 0.42, 0.03], [-0.06, 0, 0]);

  // Sacro, asas ilíacas e anel pélvico
  elipse("pelve", [0, 3.74, -0.2], [0.2, 0.3, 0.09], [0.35, 0, 0]);
  curva("pelve", [v(-0.34, 3.66, 0.1), v(0, 3.42, 0.28), v(0.34, 3.66, 0.1)], 0.055);

  for (const s of [-1, 1]) {
    elipse("pelve", [s * 0.36, 3.92, -0.08], [0.3, 0.33, 0.05], [0.1, s * 0.75, s * -0.5]);
    curva("pelve", [v(s * 0.14, 4.0, -0.24), v(s * 0.38, 4.24, -0.16), v(s * 0.62, 4.06, 0.12), v(s * 0.52, 3.72, 0.1)], 0.042);
    curva("pelve", [v(s * 0.42, 3.58, 0.02), v(s * 0.34, 3.24, -0.04), v(s * 0.2, 3.22, 0.1), v(s * 0.07, 3.42, 0.27)], 0.05);
    // Quadril: acetábulo, cabeça, colo e trocânteres
    adicionar("quadril", new THREE.TorusGeometry(0.15, 0.035, 10, 28), [s * 0.47, 3.62, 0.03], [0, Math.PI / 2, s * 0.5]);
    elipse("quadril", [s * 0.52, 3.6, 0.03], [0.135, 0.135, 0.135]);
    longo("quadril", v(s * 0.54, 3.59, 0.03), v(s * 0.76, 3.4), 0.075, 1.2, 1.5);
    elipse("quadril", [s * 0.79, 3.45, -0.01], [0.09, 0.13, 0.1]);
    elipse("quadril", [s * 0.69, 3.24, -0.05], [0.055, 0.06, 0.05]);
    // Fêmur, joelho e perna
    longo("femur", v(s * 0.76, 3.42), v(s * 0.47, 1.72), 0.075, 1.35, 1.9);
    for (const c of [-1, 1]) elipse("joelho", [s * 0.46 + c * 0.075, 1.7, -0.02], [0.085, 0.1, 0.13]);
    elipse("joelho", [s * 0.46, 1.76, 0.16], [0.075, 0.09, 0.04]);
    elipse("joelho", [s * 0.46, 1.52, 0], [0.17, 0.06, 0.12]);
    longo("tibia", v(s * 0.46, 1.52), v(s * 0.43, 0.22), 0.062, 2.0, 1.6);
    longo("tibia", v(s * 0.61, 1.44, -0.06), v(s * 0.54, 0.14, -0.03), 0.026, 1.8, 1.8);
    elipse("tornozelo", [s * 0.34, 0.2, 0.01], [0.04, 0.075, 0.06]);
    elipse("tornozelo", [s * 0.545, 0.17, -0.01], [0.04, 0.085, 0.055]);
    elipse("tornozelo", [s * 0.44, 0.12, 0.03], [0.09, 0.07, 0.13]);
    elipse("pe", [s * 0.45, 0.0, -0.14], [0.075, 0.08, 0.17]);
    elipse("pe", [s * 0.46, 0.05, 0.2], [0.11, 0.055, 0.1]);
    for (let d = 0; d < 5; d++) {
      const x = s * (0.37 + d * 0.052);
      longo("pe", v(x, 0.05, 0.26), v(s * (0.35 + d * 0.068), -0.03, 0.6 - d * 0.03), 0.02, 1.4, 1.5);
      longo("pe", v(s * (0.35 + d * 0.068), -0.03, 0.62 - d * 0.03), v(s * (0.345 + d * 0.074), -0.05, 0.8 - d * 0.045), 0.017, 1.4, 1.3);
    }
    // Cintura escapular e membro superior
    curva("ombro", [v(s * 0.09, 6.12, 0.34), v(s * 0.35, 6.2, 0.36), v(s * 0.62, 6.24, 0.12), v(s * 0.86, 6.22, 0)], 0.036);
    elipse("ombro", [s * 0.56, 5.74, -0.4], [0.21, 0.36, 0.028], [0.12, s * -0.35, s * 0.22]);
    curva("ombro", [v(s * 0.42, 5.92, -0.44), v(s * 0.66, 6.08, -0.36), v(s * 0.92, 6.2, -0.08)], 0.034);
    elipse("ombro", [s * 0.9, 6.02, 0], [0.125, 0.13, 0.125]);
    longo("umero", v(s * 0.93, 6.02), v(s * 1.06, 4.62), 0.056, 1.8, 1.7);
    elipse("cotovelo", [s * 1.06, 4.6, 0], [0.14, 0.06, 0.06]);
    elipse("cotovelo", [s * 1.02, 4.58, -0.07], [0.05, 0.1, 0.05]);
    longo("antebraco", v(s * 1.02, 4.56, -0.03), v(s * 1.12, 3.36, 0), 0.036, 1.9, 1.3); // ulna
    longo("antebraco", v(s * 1.13, 4.48, 0.02), v(s * 1.24, 3.38, 0.02), 0.036, 1.4, 1.5); // rádio
    longo("punho", v(s * 1.22, 3.56, 0.02), v(s * 1.25, 3.32, 0.02), 0.05, 1.1, 1.7);
    for (let l = 0; l < 2; l++) for (let c = 0; c < 4; c++) elipse("punho", [s * (1.13 + c * 0.05), 3.25 - l * 0.065, 0.02], [0.03, 0.036, 0.034]);
    for (let d = 0; d < 5; d++) {
      const polegar = d === 4;
      const x0 = 1.13 + d * 0.043;
      const x1 = polegar ? 1.42 : 1.09 + d * 0.068;
      const y1 = polegar ? 2.98 : 2.86;
      const comp = [0.3, 0.38, 0.41, 0.37, 0.24][d];
      longo("mao", v(s * x0, 3.14, 0.02), v(s * x1, y1, 0.03), 0.018, 1.4, 1.6);
      const dx = polegar ? 0.06 : (d - 1.5) * 0.02;
      longo("mao", v(s * x1, y1 - 0.02, 0.03), v(s * (x1 + dx / 2), y1 - comp * 0.52, 0.05), 0.015, 1.5, 1.4);
      longo("mao", v(s * (x1 + dx / 2), y1 - comp * 0.55, 0.05), v(s * (x1 + dx), y1 - comp, 0.08), 0.013, 1.4, 1.3);
    }
  }
  grupo.position.y = -3.8;
  return { grupo, pecas };
}

export default function Esqueleto3D(p: Props) {
  let caixa!: HTMLDivElement;

  onMount(() => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    caixa.appendChild(renderer.domElement);

    const cena = new THREE.Scene();
    cena.background = new THREE.Color("#1b2c39");
    cena.fog = new THREE.Fog("#1b2c39", 15, 32);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(1.6, 0.5, 13);

    cena.add(new THREE.HemisphereLight("#bde7ff", "#0b1016", 1.1));
    const chave = new THREE.DirectionalLight("#ffffff", 2.2);
    chave.position.set(4, 8, 6);
    cena.add(chave);
    const recorte = new THREE.DirectionalLight("#2dd4bf", 2.5);
    recorte.position.set(-5, 3, -6);
    cena.add(recorte);

    // Piso com grade holográfica
    const grade = new THREE.GridHelper(20, 40, "#1f6f68", "#12303a");
    grade.position.y = -3.9;
    (grade.material as THREE.Material).transparent = true;
    (grade.material as THREE.Material).opacity = 0.35;
    cena.add(grade);

    const { grupo, pecas } = montarEsqueleto();
    cena.add(grupo);

    const controles = new OrbitControls(camera, renderer.domElement);
    controles.enableDamping = true;
    controles.enablePan = false;
    controles.minDistance = 3;
    controles.maxDistance = 20;
    controles.autoRotate = true;
    controles.autoRotateSpeed = 0.6;

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(cena, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const ajustar = () => {
      const { clientWidth: w, clientHeight: h } = caixa;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      // Corpo inteiro visível também em palcos estreitos
      camera.fov = camera.aspect < 0.55 ? 48 : 38;
      camera.updateProjectionMatrix();
    };
    const obs = new ResizeObserver(ajustar);
    obs.observe(caixa);
    ajustar();

    // Interação: raycast para hover/clique
    const raio = new THREE.Raycaster();
    const ponteiro = new THREE.Vector2(9, 9);
    let pairando: string | null = null;
    let arrastou = false;
    let inicio = { x: 0, y: 0 };
    const mover = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ponteiro.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (e.buttons && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 6) arrastou = true;
    };
    const clicar = () => {
      if (!arrastou && pairando && pairando !== "geral") p.selecionar(pairando);
      arrastou = false;
    };
    const el = renderer.domElement;
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerdown", (e) => {
      arrastou = false;
      inicio = { x: e.clientX, y: e.clientY };
    });
    el.addEventListener("pointerup", clicar);
    el.addEventListener("pointerleave", () => ponteiro.set(9, 9));

    let quadro = 0;
    let visivel = true;
    const io = new IntersectionObserver(([e]) => (visivel = e.isIntersecting));
    io.observe(caixa);
    const relogio = new THREE.Clock();

    const laco = () => {
      quadro = requestAnimationFrame(laco);
      if (!visivel || document.hidden) return;
      const t = relogio.getElapsedTime();

      raio.setFromCamera(ponteiro, camera);
      const alvo = raio.intersectObjects(grupo.children, false)[0];
      const novo = (alvo?.object.userData.regiao as string) ?? null;
      if (novo !== pairando) {
        pairando = novo;
        p.pairar(novo && novo !== "geral" ? novo : null);
        el.style.cursor = novo && novo !== "geral" ? "pointer" : "grab";
        controles.autoRotate = !novo;
      }

      for (const { regiao, malha } of pecas) {
        const mat = malha.material as THREE.MeshStandardMaterial;
        const ativo = p.ativas.has(regiao);
        let alvoBrilho = 0;
        if (regiao === p.selecionada) alvoBrilho = 1.6;
        else if (regiao === pairando && regiao !== "geral") alvoBrilho = 1.1;
        else if (ativo && regiao !== "geral") alvoBrilho = 0.32 + Math.sin(t * 2.2) * 0.1;
        mat.color.lerpColors(OSSO, BRILHO, Math.min(mat.emissiveIntensity, 1) * 0.8);
        mat.emissiveIntensity += (alvoBrilho - mat.emissiveIntensity) * 0.15;
      }
      controles.update();
      composer.render();
    };
    laco();

    onCleanup(() => {
      cancelAnimationFrame(quadro);
      obs.disconnect();
      io.disconnect();
      controles.dispose();
      composer.dispose();
      grupo.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      el.remove();
    });
  });

  return <div class="esqueleto" ref={caixa} aria-label="Esqueleto 3D: clique numa região para ver os modelos" />;
}
