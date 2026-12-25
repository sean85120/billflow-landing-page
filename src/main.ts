import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { startHero } from "./hero";
import { freightSubsidy } from "./pricing";

function connectJoints(): void {
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    for (const art of document.querySelectorAll<HTMLElement>(".joint-art")) {
      const tl = gsap.timeline({ scrollTrigger: { trigger: art, start: "top 82%" } });
      const moving = art.querySelectorAll(".bar-b, .t-head, .coupler");
      tl.from(moving, {
        x: "24vw",
        autoAlpha: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: "power3.out",
      });
      tl.from(art.querySelectorAll(".ribs"), { x: 72, duration: 1.2, ease: "power3.out" }, 0);
    }
  });
}

function weighTicket(): void {
  const input = document.querySelector<HTMLInputElement>("#net");
  const net = document.querySelector("[data-net]");
  const tons = document.querySelector("[data-tons]");
  const fee = document.querySelector("[data-fee]");
  if (!input || !net || !tons || !fee) return;
  const format = new Intl.NumberFormat("en-US");
  const update = () => {
    const kg = Number(input.value);
    const result = freightSubsidy(kg);
    net.textContent = `${format.format(kg)} kg`;
    tons.textContent = `${result.tons.toFixed(2)} 噸`;
    fee.textContent = `${format.format(result.fee)} 元`;
  };
  input.addEventListener("input", update);
  update();
}

function copyTabs(): void {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>(".copies [role=tab]")];
  const select = (chosen: HTMLButtonElement) => {
    const rest = tabs.filter((tab) => tab !== chosen);
    [chosen, ...rest].forEach((tab, depth) => {
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      tab.setAttribute("aria-selected", String(depth === 0));
      tab.tabIndex = depth === 0 ? 0 : -1;
      panel?.setAttribute("data-depth", String(depth));
      if (panel) panel.inert = depth !== 0;
    });
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      if (!step || !next) return;
      select(next);
      next.focus();
    });
  });
  const first = tabs[0];
  if (first) select(first);
}

const stage = document.getElementById("stage");
if (stage) void startHero(stage);
connectJoints();
weighTicket();
copyTabs();
