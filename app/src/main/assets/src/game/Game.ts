import * as THREE from "three";
import { Client, Room } from "colyseus.js";
import { Character, colorFromName } from "./Character";
import type { ChatMsg } from "@shared/types";

const SPEED = 16, GRAVITY = 70, JUMP = 24;

export class Game {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600);
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private room!: Room;
  private me: Character;
  private remotes = new Map<string, { ch: Character; st: any }>();
  private parts = new Map<string, { mesh: THREE.Mesh; st: any }>();
  private keys = new Set<string>();
  private pos = new THREE.Vector3(0, 6, 0);
  private vy = 0; private onGround = false; private facing = 0;
  private yaw = 0; private pitch = 0.35; private dist = 16;
  private anim = "idle"; private netT = 0; private raf = 0;
  private joy = { x: 0, y: 0 }; private jumpHeld = false;
  private cleanup: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private token: string, private placeId: string,
              private nick: string, private onChat: (m: ChatMsg) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.Fog(0x87ceeb, 120, 400);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(60, 100, 40);
    sun.castShadow = true;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -80;
    sun.shadow.camera.right = sun.shadow.camera.top = 80;
    sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000),
      new THREE.MeshLambertMaterial({ color: 0x5da05d }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.scene.add(ground, new THREE.GridHelper(1000, 250, 0x4a8a4a, 0x4a8a4a));

    this.me = new Character(colorFromName(nick), nick);
    this.scene.add(this.me.root);
    this.bindInput();
  }

  async start() {
    const client = new Client(`ws://${location.hostname}:2567`);
    this.room = await client.joinOrCreate("game", { token: this.token, placeId: this.placeId });
    const st: any = this.room.state;

    st.players.onAdd((p: any, id: string) => {
      if (id === this.room.sessionId) return;
      const ch = new Character(colorFromName(p.name), p.name);
      ch.root.position.set(p.x, p.y, p.z);
      this.scene.add(ch.root);
      this.remotes.set(id, { ch, st: p });
    });
    st.players.onRemove((_p: any, id: string) => {
      const r = this.remotes.get(id);
      if (r) { this.scene.remove(r.ch.root); this.remotes.delete(id); }
    });

    st.parts.onAdd((p: any, id: string) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: p.color }));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.set(p.sx, p.sy, p.sz);
      this.scene.add(mesh);
      this.parts.set(id, { mesh, st: p });
    });
    st.parts.onRemove((_p: any, id: string) => {
      const e = this.parts.get(id);
      if (e) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); (e.mesh.material as THREE.Material).dispose(); this.parts.delete(id); }
    });

    this.room.onMessage("chat", (m: ChatMsg) => this.onChat(m));
    this.room.onLeave(() => this.onChat({ from: "system", text: "Отключено от сервера", t: Date.now() }));

    this.resize();
    this.clock.start();
    this.raf = requestAnimationFrame(this.loop);
  }

  setMove(x: number, y: number) { this.joy.x = x; this.joy.y = y; }
  setJump(v: boolean) { this.jumpHeld = v; }
  sendChat(text: string) { this.room?.send("chat", text); }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.room?.leave();
    this.renderer.dispose();
  }

  // ---------- input ----------
  private bindInput() {
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    const kd = (e: KeyboardEvent) => { if (!typing(e)) { this.keys.add(e.code); if (e.code === "Space") e.preventDefault(); } };
    const ku = (e: KeyboardEvent) => this.keys.delete(e.code);
    // камера: драг по канвасу (мышь и палец), дельты считаем сами
    const last = new Map<number, { x: number; y: number }>();
    const pd = (e: PointerEvent) => { last.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.canvas.setPointerCapture(e.pointerId); };
    const pu = (e: PointerEvent) => { last.delete(e.pointerId); };
    const mm = (e: PointerEvent) => {
      const l = last.get(e.pointerId);
      if (!l) return;
      const k = e.pointerType === "touch" ? 0.008 : 0.005;
      this.yaw -= (e.clientX - l.x) * k;
      this.pitch = Math.max(-0.2, Math.min(1.4, this.pitch + (e.clientY - l.y) * k));
      l.x = e.clientX; l.y = e.clientY;
    };
    const wh = (e: WheelEvent) => { this.dist = Math.max(4, Math.min(40, this.dist + e.deltaY * 0.02)); };
    const rs = () => this.resize();
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("resize", rs);
    this.canvas.addEventListener("pointerdown", pd);
    this.canvas.addEventListener("pointerup", pu);
    this.canvas.addEventListener("pointercancel", pu);
    this.canvas.addEventListener("pointermove", mm);
    this.canvas.addEventListener("wheel", wh, { passive: true });
    this.cleanup.push(() => {
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
      window.removeEventListener("resize", rs);
      this.canvas.removeEventListener("pointerdown", pd); this.canvas.removeEventListener("pointerup", pu);
      this.canvas.removeEventListener("pointercancel", pu); this.canvas.removeEventListener("pointermove", mm); this.canvas.removeEventListener("wheel", wh);
    });
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- simulation ----------
  private groundAt(x: number, z: number, y: number) {
    let h = 0;
    for (const { st: p } of this.parts.values()) {
      const top = p.y + p.sy / 2;
      if (Math.abs(x - p.x) <= p.sx / 2 + 0.4 && Math.abs(z - p.z) <= p.sz / 2 + 0.4 && top <= y + 0.6 && top > h) h = top;
    }
    return h;
  }

  private loop = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    const k = this.keys;
    const f = Math.max(-1, Math.min(1, (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0) - this.joy.y));
    const r = Math.max(-1, Math.min(1, (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0) + this.joy.x));
    const moving = Math.hypot(f, r) > 0.15;

    if (moving) {
      // вперёд = от камеры, вправо = перпендикуляр
      let dx = -Math.sin(this.yaw) * f + Math.cos(this.yaw) * r;
      let dz = -Math.cos(this.yaw) * f - Math.sin(this.yaw) * r;
      const len = Math.hypot(dx, dz); dx /= len; dz /= len;
      const mag = Math.min(1, Math.hypot(f, r));
      this.pos.x += dx * SPEED * mag * dt; this.pos.z += dz * SPEED * mag * dt;
      this.facing = Math.atan2(dx, dz);
    }

    if ((k.has("Space") || this.jumpHeld) && this.onGround) { this.vy = JUMP; this.onGround = false; }
    const prevY = this.pos.y;
    this.vy -= GRAVITY * dt;
    this.pos.y += this.vy * dt;
    const g = this.groundAt(this.pos.x, this.pos.z, prevY);
    if (this.pos.y <= g && this.vy <= 0) { this.pos.y = g; this.vy = 0; this.onGround = true; }
    else this.onGround = false;
    if (this.pos.y < -60) { this.pos.set(0, 6, 0); this.vy = 0; }

    this.anim = !this.onGround ? "jump" : moving ? "walk" : "idle";
    this.me.root.position.copy(this.pos);
    this.me.root.rotation.y = this.facing;
    this.me.animate(this.anim, dt);

    // сеть: 15 Гц
    this.netT += dt;
    if (this.netT > 1 / 15) {
      this.netT = 0;
      this.room.send("move", { x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: this.facing, anim: this.anim });
    }

    // удалённые игроки: сглаживание к серверному состоянию
    const a = 1 - Math.exp(-15 * dt);
    for (const { ch, st } of this.remotes.values()) {
      ch.root.position.lerp(new THREE.Vector3(st.x, st.y, st.z), a);
      const d = ((st.ry - ch.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ch.root.rotation.y += d * a;
      ch.animate(st.anim, dt);
    }

    // части (позиции могут меняться Lua-скриптом)
    for (const { mesh, st } of this.parts.values()) {
      mesh.position.set(st.x, st.y, st.z);
      mesh.scale.set(st.sx, st.sy, st.sz);
    }

    // камера от 3-го лица
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.pos.x + Math.sin(this.yaw) * cp * this.dist,
      this.pos.y + 3 + Math.sin(this.pitch) * this.dist,
      this.pos.z + Math.cos(this.yaw) * cp * this.dist);
    this.camera.lookAt(this.pos.x, this.pos.y + 3, this.pos.z);
  }
}
