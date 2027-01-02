/* Tiempos de palabra medidos sobre la voz. */
export default async (kit) => {
  const P = await (await fetch(kit.asset("palabras.json"))).json();
  const S = Object.fromEntries(Object.keys(P).map((id) => [id, kit.scene(id).start]));
  const norm = (w) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const dice = (ref) => {
    const [id, w, n = "1"] = ref.split(" ");
    const f = P[id].filter(([p]) => norm(p) === norm(w))[+n - 1];
    if (!f) throw new Error(ref);
    return S[id] + 0.1 + f[1];
  };
  return { S, dice, P };
};
