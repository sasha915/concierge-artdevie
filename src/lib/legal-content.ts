/**
 * Pages légales de l'application (29 décembre) : brouillons à faire valider par Sasha, puis par un juriste, avant toute
 * ouverture aux membres ou dépôt sur l'App Store et Google Play (qui exigent une politique de confidentialité en ligne).
 * Textes publics : aucune formule nommée, aucun tarif, aucune promesse de concierge référent ni de demandes illimitées.
 * Identifiants repris des mentions légales d'artdevie.co (29 décembre). Reste entre crochets : le médiateur de la consommation.
 */
export type LegalPage = "confidentialite" | "conditions" | "remboursement";
export const LEGAL_PAGES: readonly LegalPage[] = ["confidentialite", "conditions", "remboursement"];
export const LEGAL_UPDATED = "2026-12-29";

type Section = { title: string; paragraphs: string[] };
type Doc = { title: string; intro: string; sections: Section[] };

const COMPANY_FR = "Art de Vie, société par actions simplifiée au capital de 100 euros, immatriculée au RCS de Paris sous le numéro 988 132 866, dont le siège est situé 58 avenue de Wagram, 75017 Paris";
const COMPANY_EN = "Art de Vie, a French simplified joint-stock company (SAS) with a share capital of 100 euros, registered in Paris under number 988 132 866, whose registered office is at 58 avenue de Wagram, 75017 Paris, France";

export const LEGAL: Record<LegalPage, { fr: Doc; en: Doc }> = {
  confidentialite: {
    fr: {
      title: "Politique de confidentialité",
      intro: `L'application Art de Vie est éditée par ${COMPANY_FR}. Nous y traitons les données nécessaires à votre adhésion et à vos demandes, et rien d'autre. Pour toute question : contact@artdevie.co.`,
      sections: [
        { title: "Les données que nous traitons", paragraphs: [
          "Votre identité et vos coordonnées (nom, adresse e-mail, téléphone), votre adhésion et vos factures.",
          "Vos demandes, nos échanges à leur sujet, les documents joints, vos avis, ainsi que les préférences que vous choisissez de nous confier (goûts, habitudes de voyage, régime alimentaire).",
          "Les proches que vous autorisez à faire des demandes en votre nom : leur nom, leur adresse e-mail et le lien qui vous unit.",
          "Les données techniques indispensables au fonctionnement et à la sécurité du service : connexions, fuseau horaire, langue. Nous n'utilisons aucun traceur publicitaire ni outil de mesure d'audience.",
        ] },
        { title: "Pourquoi nous les traitons", paragraphs: [
          "Pour exécuter votre adhésion et vos demandes (base légale : le contrat qui nous lie), pour facturer et tenir notre comptabilité (obligation légale), et pour sécuriser le service (intérêt légitime).",
          "Nous ne vendons ni ne louons vos données. Nous ne les utilisons pas pour vous adresser de la publicité.",
        ] },
        { title: "Qui y a accès", paragraphs: [
          "Les membres de notre équipe qui traitent vos demandes, et seulement eux.",
          "Nos prestataires techniques, pour ce qui relève de leur service : l'hébergement de l'application et de sa base de données (Lovable Cloud), le paiement de l'adhésion et des prestations (Mollie), les alertes envoyées à notre équipe (WhatsApp, Meta), l'organisation interne de nos demandes (ClickUp) et la connexion de notre équipe (Google). Certains de ces prestataires peuvent traiter des données hors de l'Union européenne ; ils le font alors dans le cadre des garanties prévues par le règlement général sur la protection des données (clauses contractuelles types ou décision d'adéquation).",
          "Les établissements et partenaires auprès desquels nous réservons pour vous reçoivent uniquement ce qu'exige votre réservation (par exemple un nom et un nombre de couverts).",
        ] },
        { title: "Combien de temps nous les gardons", paragraphs: [
          "Tant que votre compte est ouvert. Si vous supprimez votre compte depuis l'application (Membership, « Supprimer mon compte »), il est fermé immédiatement et vos données sont effacées sous trente jours.",
          "Seules vos factures sont conservées dix ans, comme l'impose le droit comptable.",
        ] },
        { title: "Vos droits", paragraphs: [
          "Vous pouvez accéder à vos données, les rectifier, les faire effacer, en demander une copie, vous opposer à un traitement ou en demander la limitation, en écrivant à contact@artdevie.co. Nous vous répondons sous un mois.",
          "Vous pouvez aussi saisir la Commission nationale de l'informatique et des libertés (www.cnil.fr).",
        ] },
      ],
    },
    en: {
      title: "Privacy policy",
      intro: `The Art de Vie app is published by ${COMPANY_EN}. We process the data needed for your membership and your requests, and nothing else. For any question: contact@artdevie.co.`,
      sections: [
        { title: "The data we process", paragraphs: [
          "Your identity and contact details (name, e-mail address, phone), your membership and your invoices.",
          "Your requests, our exchanges about them, attached documents, your reviews, and the preferences you choose to share with us (tastes, travel habits, diet).",
          "The trusted people you allow to make requests on your behalf: their name, e-mail address and relationship to you.",
          "The technical data needed to run and secure the service: sign-ins, time zone, language. We use no advertising trackers and no audience measurement tools.",
        ] },
        { title: "Why we process it", paragraphs: [
          "To carry out your membership and your requests (legal basis: our contract), to invoice and keep our accounts (legal obligation), and to secure the service (legitimate interest).",
          "We never sell or rent your data, and we do not use it to send you advertising.",
        ] },
        { title: "Who can access it", paragraphs: [
          "The members of our team who handle your requests, and only them.",
          "Our technical providers, for their part of the service: hosting of the app and its database (Lovable Cloud), payment of the membership and services (Mollie), alerts sent to our team (WhatsApp, Meta), internal organisation of our requests (ClickUp) and our team's sign-in (Google). Some of these providers may process data outside the European Union; they then do so under the safeguards of the General Data Protection Regulation (standard contractual clauses or an adequacy decision).",
          "The venues and partners we book with on your behalf receive only what your booking requires (for example a name and the number of guests).",
        ] },
        { title: "How long we keep it", paragraphs: [
          "For as long as your account is open. If you delete your account from the app (Membership, « Delete my account »), it is closed immediately and your data is erased within thirty days.",
          "Only your invoices are kept for ten years, as accounting law requires.",
        ] },
        { title: "Your rights", paragraphs: [
          "You may access, correct or erase your data, ask for a copy, object to or restrict its processing, by writing to contact@artdevie.co. We reply within one month.",
          "You may also contact the French data protection authority, the CNIL (www.cnil.fr).",
        ] },
      ],
    },
  },
  conditions: {
    fr: {
      title: "Conditions générales d'utilisation et de vente",
      intro: `Ces conditions régissent l'application Art de Vie et l'adhésion à notre conciergerie, proposées par ${COMPANY_FR}.`,
      sections: [
        { title: "L'accès à l'application", paragraphs: [
          "L'application est réservée aux personnes à qui nous avons ouvert un compte, et aux proches qu'elles autorisent. Vos identifiants sont personnels : vous veillez à leur confidentialité.",
          "Vous pouvez fermer votre compte à tout moment depuis l'application.",
        ] },
        { title: "L'adhésion", paragraphs: [
          "L'adhésion donne accès à notre conciergerie dans les conditions de la formule convenue avec vous lors de l'ouverture de votre compte, dont le prix vous est indiqué avant tout paiement et figure sur vos factures.",
          "Elle est réglée selon la périodicité convenue, par prélèvement automatique ou à réception de facture. Elle se renouvelle à son échéance, sauf résiliation de votre part avant celle-ci ; la résiliation prend effet à la fin de la période en cours. Lorsque l'adhésion est prise en charge par un tiers, par exemple un club, les conditions convenues avec ce tiers s'appliquent.",
        ] },
        { title: "Les demandes et les prestations", paragraphs: [
          "Nous recherchons, proposons et réservons pour vous des prestations fournies par des établissements et des partenaires tiers (restaurants, hôtels, transport, bien-être, événements…). Lorsque nous réservons, nous agissons en votre nom et pour votre compte, comme mandataire. Chaque prestation vous est présentée avec son prix et ses conditions avant toute confirmation de votre part.",
          "Les prestations sont exécutées par ces tiers selon leurs propres conditions, notamment d'annulation, que nous vous communiquons. Nous faisons tout notre possible pour obtenir ce que vous demandez, sans pouvoir garantir la disponibilité d'une table, d'une chambre ou d'une place.",
          "Les prestations réservées pour vous vous sont facturées, avec, le cas échéant, la commission prévue par votre formule.",
        ] },
        { title: "Le paiement", paragraphs: [
          "Les paiements sont traités par notre prestataire Mollie. Nous n'avons jamais accès à vos données bancaires complètes.",
        ] },
        { title: "Responsabilité", paragraphs: [
          "Nous répondons de la bonne exécution de nos propres services. Les prestations des établissements et partenaires relèvent de leur responsabilité, dans les limites prévues par la loi.",
        ] },
        { title: "Réclamations et litiges", paragraphs: [
          "Pour toute réclamation, écrivez-nous à contact@artdevie.co. À défaut d'accord, vous pouvez recourir gratuitement au médiateur de la consommation [nom et coordonnées du médiateur].",
          "Ces conditions sont soumises au droit français.",
        ] },
      ],
    },
    en: {
      title: "Terms of use and sale",
      intro: `These terms govern the Art de Vie app and membership of our concierge service, offered by ${COMPANY_EN}.`,
      sections: [
        { title: "Access to the app", paragraphs: [
          "The app is reserved for people for whom we have opened an account, and for the trusted people they authorise. Your sign-in details are personal: you keep them confidential.",
          "You may close your account at any time from the app.",
        ] },
        { title: "Membership", paragraphs: [
          "Membership gives access to our concierge service under the plan agreed with you when your account was opened; its price is shown to you before any payment and appears on your invoices.",
          "It is paid at the agreed frequency, by direct debit or on invoice. It renews at the end of each period unless you cancel before then; cancellation takes effect at the end of the current period. When the membership is paid by a third party, such as a club, the terms agreed with that third party apply.",
        ] },
        { title: "Requests and services", paragraphs: [
          "We search for, propose and book services provided by third-party venues and partners (restaurants, hotels, transport, wellness, events…). When we book, we act in your name and on your behalf, as your agent. Each service is presented to you with its price and terms before you confirm it.",
          "Services are carried out by these third parties under their own terms, including cancellation terms, which we pass on to you. We do our utmost to obtain what you ask for, but cannot guarantee the availability of a table, a room or a seat.",
          "Services booked for you are invoiced to you, together with any commission set by your plan.",
        ] },
        { title: "Payment", paragraphs: [
          "Payments are processed by our provider Mollie. We never have access to your full bank details.",
        ] },
        { title: "Liability", paragraphs: [
          "We are responsible for the proper performance of our own services. Services provided by venues and partners are their responsibility, within the limits set by law.",
        ] },
        { title: "Complaints and disputes", paragraphs: [
          "For any complaint, write to contact@artdevie.co. If we cannot agree, you may turn, free of charge, to the consumer mediator [name and contact details of the mediator].",
          "These terms are governed by French law.",
        ] },
      ],
    },
  },
  remboursement: {
    fr: {
      title: "Rétractation, annulation et remboursement",
      intro: "Cette page résume vos droits et nos règles lorsque vous renoncez à votre adhésion ou à une prestation.",
      sections: [
        { title: "Votre adhésion", paragraphs: [
          "Vous disposez de quatorze jours à compter de la souscription pour renoncer à votre adhésion, sans avoir à vous justifier, en nous écrivant à contact@artdevie.co. Nous vous remboursons dans les quatorze jours suivant votre demande, par le moyen de paiement utilisé.",
          "Si vous nous avez demandé de traiter des demandes pendant ce délai, le montant correspondant au service déjà rendu reste dû, au prorata.",
          "Au-delà, vous pouvez résilier votre adhésion à tout moment : elle prend fin à l'échéance de la période en cours, sans remboursement de celle-ci.",
        ] },
        { title: "Les prestations réservées pour vous", paragraphs: [
          "Les réservations de restaurant, d'hébergement, de transport et de loisirs à une date déterminée ne donnent pas lieu à un droit de rétractation (article L221-28 du Code de la consommation).",
          "Vous pouvez annuler une demande depuis l'application tant qu'elle n'est pas engagée, sans frais. Une fois la réservation faite, les conditions d'annulation de l'établissement ou du partenaire s'appliquent ; nous vous les indiquons avant votre confirmation et vous informons d'éventuels frais.",
        ] },
        { title: "Les remboursements", paragraphs: [
          "Lorsqu'un remboursement est dû, il est fait par le moyen de paiement utilisé, sous quatorze jours. Si un établissement nous rembourse une prestation annulée, nous vous reversons la somme dès sa réception.",
        ] },
      ],
    },
    en: {
      title: "Withdrawal, cancellation and refunds",
      intro: "This page sums up your rights and our rules when you withdraw from your membership or from a service.",
      sections: [
        { title: "Your membership", paragraphs: [
          "You have fourteen days from subscription to withdraw from your membership, without giving any reason, by writing to contact@artdevie.co. We refund you within fourteen days of your request, using the payment method you used.",
          "If you asked us to handle requests during that period, the amount corresponding to the service already provided remains due, pro rata.",
          "After that, you may cancel your membership at any time: it ends at the end of the current period, which is not refunded.",
        ] },
        { title: "Services booked for you", paragraphs: [
          "Restaurant, accommodation, transport and leisure bookings for a specific date carry no right of withdrawal (article L221-28 of the French Consumer Code).",
          "You may cancel a request from the app free of charge as long as nothing has been committed. Once the booking is made, the cancellation terms of the venue or partner apply; we tell you about them before you confirm and inform you of any fees.",
        ] },
        { title: "Refunds", paragraphs: [
          "When a refund is due, it is made with the payment method you used, within fourteen days. If a venue refunds us for a cancelled service, we pass the amount on to you as soon as we receive it.",
        ] },
      ],
    },
  },
};

export function isLegalPage(v: unknown): v is LegalPage {
  return typeof v === "string" && (LEGAL_PAGES as readonly string[]).includes(v);
}
