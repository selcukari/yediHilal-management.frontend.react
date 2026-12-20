const herhangiBiriVarMi = (kaynak: string, aranan: string) => {
  const set = new Set(kaynak.split(',').map(s => s.trim()));
  return aranan.split(',').some(s => set.has(s.trim()));
};

export default herhangiBiriVarMi;