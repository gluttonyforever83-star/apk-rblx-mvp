import * as THREE from "three";

function box(w: number, h: number, d: number, color: THREE.ColorRepresentation, pivotTop = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (pivotTop) g.translate(0, -h / 2, 0); // вращение вокруг плеча/бедра
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color }));
  m.castShadow = true;
  return m;
}

function nameTag(text: string) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "bold 36px sans-serif"; g.textAlign = "center";
  g.lineWidth = 6; g.strokeStyle = "#000"; g.fillStyle = "#fff";
  g.strokeText(text, 128, 44); g.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(4, 1, 1); s.position.y = 6.6;
  return s;
}

/** R6: голова, торс, 2 руки, 2 ноги — отдельные меши. Начало координат = ступни. */
export class Character {
  root = new THREE.Group();
  head = box(1.2, 1.2, 1.2, 0xf5cd30);
  torso: THREE.Mesh;
  armL: THREE.Mesh; armR: THREE.Mesh; legL: THREE.Mesh; legR: THREE.Mesh;
  private t = 0;

  constructor(color: THREE.ColorRepresentation, name?: string) {
    this.torso = box(2, 2, 1, color);
    this.armL = box(1, 2, 1, 0xf5cd30, true);
    this.armR = box(1, 2, 1, 0xf5cd30, true);
    this.legL = box(1, 2, 1, 0x2d3a8c, true);
    this.legR = box(1, 2, 1, 0x2d3a8c, true);

    this.torso.position.y = 3;
    this.head.position.y = 4.6;
    this.armL.position.set(-1.5, 4, 0);
    this.armR.position.set(1.5, 4, 0);
    this.legL.position.set(-0.5, 2, 0);
    this.legR.position.set(0.5, 2, 0);
    this.root.add(this.head, this.torso, this.armL, this.armR, this.legL, this.legR);
    if (name) this.root.add(nameTag(name));
  }

  animate(anim: string, dt: number) {
    if (anim === "walk") this.t += dt * 10;
    const s = anim === "walk" ? Math.sin(this.t) * 0.9 : 0;
    const jump = anim === "jump";
    this.armL.rotation.x = jump ? Math.PI * 0.85 : s;
    this.armR.rotation.x = jump ? Math.PI * 0.85 : -s;
    this.legL.rotation.x = jump ? -0.2 : -s;
    this.legR.rotation.x = jump ? 0.2 : s;
  }
}

export function colorFromName(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return new THREE.Color().setHSL(h / 360, 0.65, 0.5);
}
