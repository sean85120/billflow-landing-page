import { gsap } from "gsap";
import { statementTotals } from "./pricing";

const RIB_PITCH = 24;
const STAGGER = 0.5;
const number = new Intl.NumberFormat("en-US");

type Point = { x: number; y: number };

function all(root: ParentNode, selector: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(selector)];
}

function one(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}

function chip(className: string, html: string): HTMLElement {
  const el = document.createElement("span");
  el.className = `chip ${className}`;
  el.innerHTML = html;
  return el;
}

function lineLabel(line: HTMLElement): string {
  if (line.tagName !== "TR") return line.querySelector("dd")?.textContent ?? "";
  const cells = all(line, "td");
  return `${cells[0]?.textContent} ${cells[1]?.innerHTML} ${cells[3]?.textContent}`;
}

type Show = { intro: gsap.core.Timeline; loop: gsap.core.Timeline };

function build(stage: HTMLElement): Show {
  const vertical = matchMedia("(max-width: 1000px)").matches;
  const chips = one(stage, ".chips");
  const coupler = one(stage, ".coupler");
  const docs = all(stage, "[data-doc]");
  const ribs = all(stage, ".ribs");
  const bars = all(stage, ".bar");
  const totals = all(stage, "[data-total]");
  chips.replaceChildren();

  const origin = stage.getBoundingClientRect();
  const center = (el: Element): Point => {
    const box = el.getBoundingClientRect();
    return { x: box.left - origin.left + box.width / 2, y: box.top - origin.top + box.height / 2 };
  };
  const joint = center(coupler);
  const reach = vertical ? 66 : 112;
  const before = vertical ? { x: joint.x, y: joint.y - reach } : { x: joint.x - reach, y: joint.y };
  const after = vertical ? { x: joint.x, y: joint.y + reach } : { x: joint.x + reach, y: joint.y };
  const axis = vertical ? "y" : "x";
  const at = (p: Point) => ({ x: p.x, y: p.y, xPercent: -50, yPercent: -50 });

  const money = { value: 0 };
  const paint = () => {
    const sums = statementTotals(Math.round(money.value));
    for (const el of totals) {
      const key = el.dataset.total as keyof typeof sums;
      el.textContent = number.format(sums[key]);
    }
  };

  const loop = gsap.timeline({ repeat: -1, paused: true });
  const rows = all(stage, "[data-row] td");
  loop.set(rows, { color: "transparent" }, 0);
  loop.set(all(stage, ".seal"), { autoAlpha: 0 }, 0);
  loop.to(money, { value: 0, duration: 0.01, onUpdate: paint }, 0);

  let clock = 0.1;
  let running = 0;
  docs.forEach((doc, index) => {
    const scan = one(doc, ".scan");
    const seal = one(doc, ".seal");
    loop.set(scan, { autoAlpha: 1, yPercent: -100 }, clock);
    loop.to(scan, { yPercent: 0, duration: 0.75, ease: "power1.inOut" }, clock);
    loop.set(scan, { autoAlpha: 0 }, clock + 0.76);
    loop.fromTo(
      seal,
      { autoAlpha: 0, scale: 1.9 },
      { autoAlpha: 1, scale: 1, duration: 0.24, ease: "power3.in", immediateRender: false },
      clock + 0.85,
    );
    loop.to(doc, { scale: 0.985, duration: 0.07, yoyo: true, repeat: 1 }, clock + 1.09);

    const lines = all(doc, "[data-line]");
    const start = clock + 1.3;
    lines.forEach((line, order) => {
      const row = one(stage, `[data-row="${line.dataset.line}"]`);
      const name = row.querySelector("td")?.textContent ?? "";
      const sum = row.querySelector("[data-sum]")?.textContent ?? "0";
      const incoming = chip(index === 1 ? "chip-in chip-pink" : "chip-in", lineLabel(line));
      const outgoing = chip("chip-out", `${name} ${sum}`);
      chips.append(incoming, outgoing);
      const t = start + order * STAGGER;
      loop.set(incoming, { ...at(center(line)), autoAlpha: 1, scale: 1 }, t);
      loop.to(incoming, { ...at(before), duration: 0.5, ease: "power2.inOut" }, t);
      loop.to(
        incoming,
        { [axis]: joint[axis], scale: 0.6, duration: 0.24, ease: "power1.in" },
        t + 0.5,
      );
      loop.set(incoming, { autoAlpha: 0 }, t + 0.74);
      loop.set(outgoing, { ...at(joint), autoAlpha: 1, scale: 0.6 }, t + 0.76);
      loop.to(outgoing, { ...at(after), scale: 1, duration: 0.24, ease: "power1.out" }, t + 0.76);
      loop.to(outgoing, { ...at(center(row)), duration: 0.46, ease: "power2.inOut" }, t + 1);
      loop.to(outgoing, { autoAlpha: 0, duration: 0.14 }, t + 1.42);
      loop.set(row.querySelectorAll("td"), { color: "#14202f" }, t + 1.42);
      loop.fromTo(
        row,
        { backgroundColor: "#fbeeb6" },
        { backgroundColor: "rgba(251,238,182,0)", duration: 0.9, immediateRender: false },
        t + 1.42,
      );
      running += Number(sum.replace(",", ""));
      loop.to(money, { value: running, duration: 0.3, onUpdate: paint }, t + 1.42);
    });
    const pass = lines.length * STAGGER + 0.5;
    loop.to(
      ribs,
      { [axis]: `+=${RIB_PITCH * 3}`, duration: pass, ease: "sine.inOut" },
      start + 0.4,
    );
    loop.set(ribs, { [axis]: 0 }, start + 0.4 + pass);
    const leave = start + lines.length * STAGGER + 0.35;
    loop.to(
      doc,
      { x: vertical ? "-115vw" : "-60vw", rotation: -14, duration: 0.6, ease: "power2.in" },
      leave,
    );
    clock = leave + 0.3;
  });

  const rest = clock + 4.2;
  loop.to(rows, { color: "transparent", duration: 0.4 }, rest);
  loop.to(money, { value: 0, duration: 0.4, onUpdate: paint }, rest);
  loop.set(all(stage, ".seal"), { autoAlpha: 0 }, rest);
  [...docs].reverse().forEach((doc, i) => {
    loop.to(doc, { x: 0, rotation: 0, duration: 0.6, ease: "power3.out" }, rest + 0.15 + i * 0.12);
  });

  const intro = gsap.timeline({ paused: true });
  const gap = vertical ? 60 : 170;
  intro.set(rows, { color: "transparent" }, 0);
  intro.set(all(stage, ".seal"), { autoAlpha: 0 }, 0);
  intro.call(paint, [], 0);
  bars.forEach((bar, i) => {
    const way = i === 0 ? -1 : 1;
    intro.fromTo(bar, { [axis]: way * gap }, { [axis]: 0, duration: 1.1, ease: "power2.inOut" }, 0);
    const rib = bar.querySelector(".ribs");
    if (rib) {
      intro.fromTo(
        rib,
        { [axis]: -way * RIB_PITCH * 3 },
        { [axis]: 0, duration: 1.1, ease: "power2.inOut" },
        0,
      );
    }
  });
  intro.fromTo(
    coupler,
    { scale: 1 },
    { scale: 1.08, duration: 0.12, yoyo: true, repeat: 1, ease: "power1.out" },
    1.05,
  );
  intro.call(() => void loop.play(0), [], 1.25);

  return { intro, loop };
}

export async function startHero(stage: HTMLElement): Promise<void> {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  await document.fonts.ready;

  const toggle = stage.querySelector<HTMLButtonElement>(".motion-toggle");
  const animated = ".bar, .ribs, .coupler, .doc, .scan, .seal, [data-row], [data-row] td";
  let show = build(stage);
  let held = false;
  let visible = true;
  let width = stage.clientWidth;

  const sync = () => {
    const active = show.intro.progress() < 1 ? show.intro : show.loop;
    active.paused(held || !visible);
  };

  toggle?.removeAttribute("hidden");
  toggle?.addEventListener("click", () => {
    held = !held;
    toggle.textContent = held ? "播放動畫" : "暫停動畫";
    sync();
  });

  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    sync();
  }).observe(stage);

  let pending = 0;
  new ResizeObserver(() => {
    if (stage.clientWidth === width) return;
    width = stage.clientWidth;
    clearTimeout(pending);
    pending = window.setTimeout(() => {
      show.intro.kill();
      show.loop.kill();
      gsap.set(stage.querySelectorAll(animated), { clearProps: "all" });
      show = build(stage);
      sync();
    }, 200);
  }).observe(stage);
  sync();
}
