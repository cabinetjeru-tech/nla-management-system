import { createContext, useContext, useState, type ReactNode } from "react";
import { Download, Printer } from "lucide-react";
import { fichier, telecharger, estMobile } from "../lib/api";
import { Button, Modal, useToast } from "./ui";

const Ctx = createContext<{ ouvrirPDF: (url: string, titre?: string) => Promise<void>; exporter: (url: string) => Promise<void> }>(null as never);

/** Affiche les PDF dans l'application (impression) ; sur téléphone, les télécharge. */
export function DocumentProvider({ children }: { children: ReactNode }) {
  const [doc, setDoc] = useState<{ url: string; titre: string; blob: Blob; nom: string } | null>(null);
  const { notifier } = useToast();
  const ouvrirPDF = async (url: string, titre = "Document") => {
    try {
      const f = await fichier(url);
      if (estMobile()) { telecharger(f.blob, f.nom); return; }
      setDoc({ url: URL.createObjectURL(f.blob), titre, blob: f.blob, nom: f.nom });
    } catch (e) { notifier((e as Error).message, "erreur"); }
  };
  const exporter = async (url: string) => {
    try { const f = await fichier(url); telecharger(f.blob, f.nom); notifier("Fichier téléchargé : " + f.nom); }
    catch (e) { notifier((e as Error).message, "erreur"); }
  };
  const imprimer = () => {
    const ifr = document.getElementById("nla-pdf") as HTMLIFrameElement | null;
    try { ifr?.contentWindow?.focus(); ifr?.contentWindow?.print(); } catch { window.open(doc!.url, "_blank"); }
  };
  return (
    <Ctx.Provider value={{ ouvrirPDF, exporter }}>
      {children}
      <Modal ouvert={!!doc} titre={doc?.titre ?? ""} large="xl" onFermer={() => { if (doc) URL.revokeObjectURL(doc.url); setDoc(null); }}
        pied={<>
          <Button variante="secondaire" icone={<Download className="h-4 w-4" />} onClick={() => doc && telecharger(doc.blob, doc.nom)}>Télécharger le PDF</Button>
          <Button icone={<Printer className="h-4 w-4" />} onClick={imprimer}>Imprimer</Button>
        </>}>
        {doc && <iframe id="nla-pdf" title={doc.titre} src={doc.url} className="h-[70vh] w-full rounded border" />}
      </Modal>
    </Ctx.Provider>
  );
}
export const useDocuments = () => useContext(Ctx);
