import type { Funding } from "../types";
import { CATEGORIES, SOURCES } from "../lib/categories";
import { cpvLabel } from "../lib/cpv";
import { euros, eurosFull, fold } from "../lib/format";
import { CategoryBadge } from "./CategoryBadge";
import { Glossed } from "./Glossed";

const PRECISION: Record<Funding["precision"], string> = {
  exact: "Placé à l'adresse indiquée par la source",
  commune: "Placé à la mairie de la commune du projet",
  cited: "Placé à la mairie de la commune citée dans l'intitulé",
  buyer: "Placé à la mairie ou au siège de l'acheteur, pas sur le chantier",
};

const date = (d?: string) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);

const FRAMEWORK = /accords?[- ]cadres?|bons? de commande|marche subsequent/;
const DSP = /delegation de service public|concession/;
const LOT = /(^|[^a-z])lots?\s*(n\s*[°o]?\s*)?\d/;

export function plainText(f: Funding): string[] {
  const t = fold(f.title);
  switch (f.source) {
    case "marches": {
      const out = [
        `${f.beneficiary} a signé ce contrat avec une entreprise pour ${eurosFull(f.amount)} hors taxes, soit environ ${euros(f.amount * 1.2)} avec la TVA à 20 %. C'est le montant prévu au contrat : la dépense réelle peut être un peu différente.`,
      ];
      if (FRAMEWORK.test(t)) out.push("C'est un accord-cadre : ce montant est un plafond de commandes sur plusieurs années, pas une dépense certaine.");
      if (LOT.test(t)) out.push("Ce chantier est découpé en lots, un par corps de métier. Cherche le nom du projet pour voir tous les lots et leur total.");
      return out;
    }
    case "fondsvert":
      return [`L'État verse ${eurosFull(f.amount)} à ${f.beneficiary} au titre du Fonds vert. C'est une aide : elle ne couvre qu'une partie du coût, le reste est payé par le porteur du projet ou d'autres financeurs.`];
    case "ademe":
      return [`L'ADEME, agence de l'État, aide ${f.beneficiary} à hauteur de ${eurosFull(f.amount)}. Cette aide ne couvre qu'une partie du coût du projet.`];
    case "subventions":
      return [
        `${f.scheme ?? "Le financeur"} accorde ${eurosFull(f.amount)} à ${f.beneficiary}. C'est une aide votée par les élus, qui ne couvre en général qu'une partie du coût.`,
        ...(/avance remboursable|\bpret\b/.test(t) ? ["Il s'agit d'une avance ou d'un prêt : l'argent doit être remboursé."] : []),
      ];
    case "collectivites":
      return [
        `${f.scheme ?? "La collectivité"} accorde ${eurosFull(f.amount)} à ${f.beneficiary}. C'est une subvention votée par les élus et publiée par la collectivité elle-même.`,
        ...(f.operating ? ["Elle finance l'activité courante du bénéficiaire, pas un chantier."] : []),
      ];
    case "annonces": {
      const who = f.contractor ? ` à ${f.contractor}` : "";
      if (f.scheme === "Appel d'offres")
        return [
          `${f.beneficiary} a lancé cet appel d'offres en ${f.year ?? "?"} : c'est la preuve que ce projet a été engagé. Le montant final n'a pas été publié en données ouvertes.`,
          "Pour le connaître, on peut le demander à l'acheteur : tout document administratif achevé est communicable à qui le demande, c'est le droit d'accès garanti par la CADA.",
        ];
      if (f.amountUnknown)
        return [
          `${f.beneficiary} a attribué ce marché${who}, mais l'avis officiel ne donne pas le montant.`,
          "Pour le connaître, on peut demander le contrat à l'acheteur : c'est un document administratif communicable, droit garanti par la CADA.",
        ];
      if (DSP.test(t)) return [`${f.beneficiary} a confié ce service${who} pour une valeur estimée de ${eurosFull(f.amount)} hors taxes sur toute la durée du contrat. C'est une délégation de service public : ce montant est surtout payé par les usagers (tickets, abonnements, factures), pas directement par l'impôt.`];
      const out = [`${f.beneficiary} a attribué ce marché${who} pour ${eurosFull(f.amount)} hors taxes, soit environ ${euros(f.amount * 1.2)} avec la TVA. C'est l'avis officiel de résultat publié au BOAMP, le journal des annonces de marchés publics.`];
      if (f.scheme === "Plafond de l'accord-cadre" || FRAMEWORK.test(t)) out.push("C'est un accord-cadre : ce montant est un plafond de commandes, pas une dépense certaine.");
      return out;
    }
    case "culture":
      return [`Le ministère de la Culture participe pour ${eurosFull(f.amount)} à ces travaux. Pour un monument protégé, l'État paie en général une partie du chantier, le propriétaire et les collectivités le reste.`];
    case "relance":
      if (f.amountUnknown)
        return [
          `Ce projet a été retenu par l'État (${f.scheme ?? "plan de relance"}), mais le montant accordé n'a pas été publié en données ouvertes.`,
          "Pour le connaître, on peut le demander à la préfecture ou au ministère concerné : c'est un document administratif communicable, droit garanti par la CADA.",
        ];
      return [`L'État apporte ${eurosFull(f.amount)} à ce projet (${f.scheme ?? "plan de relance"}). C'est une aide : elle ne couvre en général qu'une partie du coût.`];
    case "agences":
      if (f.amountUnknown)
        return [`${f.scheme?.startsWith("Anah") ? "L'Anah, agence de l'État pour l'habitat, finance ici une opération qui aide les propriétaires à rénover leur logement. Les aides sont versées logement par logement : leur total n'est pas publié commune par commune." : "Le montant de cette aide n'a pas été publié."}`];
      return [`${f.scheme ?? "Une agence de l'État"} accorde ${eurosFull(f.amount)} à ${f.beneficiary}.${f.totalCost ? ` Le projet coûte ${euros(f.totalCost)} au total.` : ""}`];
    case "dotations":
      return [
        `L'État accorde ${eurosFull(f.amount)} à ${f.beneficiary}${f.scheme ? ` au titre de la ${f.scheme}` : ""}.${f.totalCost ? ` Le projet coûte ${euros(f.totalCost)} au total : la dotation n'en paie qu'une partie.` : ""}`,
        "C'est une dotation d'investissement attribuée par la préfecture aux communes et intercommunalités, souvent pour des écoles, des voiries, des ronds-points ou des salles communales.",
      ];
    case "associations":
      return [`Un ministère a versé ${eurosFull(f.amount)} à l'association ${f.beneficiary} cette année-là. C'est une aide à son fonctionnement ou à ses actions, pas un chantier.`];
    case "europe": {
      const share = f.totalCost && f.totalCost > 0 ? Math.round((f.amount / f.totalCost) * 100) : null;
      const total = f.totalCost ? ` sur un coût total de ${euros(f.totalCost)}${share !== null ? `, soit ${share} %` : ""}` : "";
      return [`L'Union européenne paie ${eurosFull(f.amount)}${total}. Le reste vient de l'État, des collectivités ou du porteur du projet. Le budget européen est alimenté en grande partie par les États membres, dont la France.`];
    }
  }
}

export function FundingCard({ f }: { f: Funding }) {
  const s = SOURCES[f.source];
  const cpv = f.source === "marches" && f.scheme ? cpvLabel(f.scheme) : null;
  const contract = f.source === "marches" || f.source === "annonces";
  return (
    <div className="fcard">
      <div className="fcard-top">
        <span className="pop-cat">
          <CategoryBadge category={f.category} size={20} />
          {CATEGORIES[f.category].label}
        </span>
        <span className={`src-tag src-${f.source}`}>{s.label}</span>
      </div>
      <h3>
        <Glossed text={f.title} />
      </h3>
      <div className="fcard-amount">
        <b>{f.amountUnknown ? "Montant non publié" : eurosFull(f.amount)}</b>
        <span>{contract ? <Glossed text="montant du marché, HT" /> : f.source === "europe" ? "part de l'Union européenne" : "subvention accordée"}</span>
      </div>
      {f.totalCost && <div className="fcard-line">Coût total du projet : {euros(f.totalCost)}</div>}
      {f.operating && f.source !== "associations" && <div className="fcard-line">Dépense de fonctionnement : elle paie l'activité courante, pas une construction.</div>}
      <div className="fcard-plain">
        <b>En clair</b>
        {plainText(f).map((line, i) => (
          <p key={i}>
            <Glossed text={line} />
          </p>
        ))}
      </div>
      <table className="attr-table">
        <tbody>
          {f.beneficiary && (
            <tr>
              <th>{contract ? "Acheteur" : "Bénéficiaire"}</th>
              <td>
                <Glossed text={f.beneficiary} />
              </td>
            </tr>
          )}
          {f.place && (
            <tr>
              <th>Commune</th>
              <td>{f.place}</td>
            </tr>
          )}
          {(f.date || f.year) && (
            <tr>
              <th>{f.source === "marches" ? <Glossed text="Notifié le" /> : f.source === "annonces" ? "Publié le" : f.source === "europe" ? "Début" : "Année"}</th>
              <td>{date(f.date) ?? f.year}</td>
            </tr>
          )}
          {f.source === "annonces" && f.contractor && (
            <tr>
              <th>Entreprise retenue</th>
              <td>{f.contractor}</td>
            </tr>
          )}
          {cpv && (
            <tr>
              <th>Ce qui est acheté</th>
              <td>{cpv}</td>
            </tr>
          )}
          {f.scheme && (
            <tr>
              <th>{f.source === "subventions" || f.source === "collectivites" || f.source === "agences" || f.source === "dotations" ? "Financeur" : f.source === "marches" ? "Code" : f.source === "annonces" ? "Type" : "Dispositif"}</th>
              <td>
                <Glossed text={f.scheme} />
              </td>
            </tr>
          )}
          {f.alsoIn && f.alsoIn.length > 0 && (
            <tr>
              <th>Aussi publié dans</th>
              <td>{f.alsoIn.map((k) => SOURCES[k].label).join(", ")}, compté une seule fois</td>
            </tr>
          )}
        </tbody>
      </table>
      {f.summary && (
        <details className="fcard-summary">
          <summary>Description</summary>
          <p>{f.summary}</p>
        </details>
      )}
      <div className="fcard-foot">
        <span>{PRECISION[f.precision]}</span>
        <span className="fcard-links">
          {f.url && (
            <a href={f.url} target="_blank" rel="noreferrer">
              {f.source === "marches" ? "Titulaire du marché" : f.source === "annonces" ? "Lire l'avis officiel" : f.source === "ademe" ? "Fiche du bénéficiaire" : "Voir la source"}
            </a>
          )}
          {f.url !== s.url && f.source !== "europe" && (
            <a href={s.url} target="_blank" rel="noreferrer">Jeu de données</a>
          )}
        </span>
      </div>
    </div>
  );
}
