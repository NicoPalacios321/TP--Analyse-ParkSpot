(() => {
  "use strict";

  const notification = typeof document !== "undefined" ? document.querySelector("#notification") : null;
  const liste = typeof document !== "undefined" ? document.querySelector("#liste-vehicules") : null;

  function afficherNotification(message) {
    if (typeof window.afficherNotification === "function") {
      window.afficherNotification(message);
      return;
    }

    if (window.ParkSpotCommun?.afficherNotification) {
      window.ParkSpotCommun.afficherNotification(message);
      return;
    }

    if (notification) {
      notification.textContent = message;
      notification.className = "notification";
      notification.hidden = false;
    }
  }

  function lireUtilisateurConnecte() {
    if (typeof window.utilisateurConnecte === "function") {
      return window.utilisateurConnecte();
    }

    if (window.ParkSpotSession?.utilisateurConnecte) {
      return window.ParkSpotSession.utilisateurConnecte();
    }

    const id = localStorage.getItem("parkspot_session");
    if (!id) return null;

    const donnees = lireDonneesLocales();
    return donnees?.utilisateurs?.find((utilisateur) => utilisateur.id === id) || null;
  }

  function lireDonneesLocales() {
    if (typeof window.lireDonnees === "function") {
      return window.lireDonnees();
    }

    if (window.ParkSpotDonnees?.lireDonnees) {
      return window.ParkSpotDonnees.lireDonnees();
    }

    const valeur = localStorage.getItem("parkspot_donnees");
    if (!valeur) return null;

    try {
      return JSON.parse(valeur);
    } catch (_) {
      return null;
    }
  }

  async function chargerDonneesLocales() {
    let donnees = lireDonneesLocales();

    if (donnees) return donnees;

    if (typeof window.chargerJeu === "function") {
      return window.chargerJeu("normal");
    }

    if (window.ParkSpotDonnees?.chargerJeu) {
      return window.ParkSpotDonnees.chargerJeu("normal");
    }

    return null;
  }

  function stationnementActif(vehicule, dateDuJour) {
    if (!vehicule.stationne || !vehicule.finStationnement) return false;

    const fin = new Date(vehicule.finStationnement);
    const maintenant = new Date(dateDuJour);

    if (Number.isNaN(fin.getTime()) || Number.isNaN(maintenant.getTime())) return false;

    // À la date et à l'heure de fin, le stationnement est terminé.
    if (fin <= maintenant) return false;

    return Number.isFinite(vehicule.latitude) && Number.isFinite(vehicule.longitude);
  }

  function afficherListe(vehicules) {
    liste.replaceChildren();

    vehicules.forEach((vehicule) => {
      const article = document.createElement("article");
      article.className = "vehicule-carte";

      const titre = document.createElement("h2");
      titre.textContent = `${vehicule.marque} ${vehicule.modele}`;

      const plaque = document.createElement("p");
      plaque.textContent = `Plaque : ${vehicule.plaque}`;

      const fin = document.createElement("p");
      fin.textContent = `Stationné jusqu'au ${new Date(vehicule.finStationnement).toLocaleString("fr-CA")}`;

      article.append(titre, plaque, fin);
      liste.append(article);
    });
  }

  function afficherCarte(vehicules) {
    if (typeof L === "undefined") {
      afficherNotification("La carte n'a pas pu être chargée.");
      return;
    }

    const carte = L.map("carte").setView([45.514, -73.56], 11);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19
    }).addTo(carte);

    const marqueurs = vehicules.map((vehicule) =>
      L.marker([vehicule.latitude, vehicule.longitude]).bindPopup(
        `<strong>${vehicule.marque} ${vehicule.modele}</strong><br>Plaque : ${vehicule.plaque}`
      )
    );

    marqueurs.forEach((marqueur) => marqueur.addTo(carte));

    if (marqueurs.length === 1) {
      carte.setView(marqueurs[0].getLatLng(), 16);
    } else if (marqueurs.length > 1) {
      const groupe = L.featureGroup(marqueurs);
      carte.fitBounds(groupe.getBounds(), { padding: [30, 30] });
    }
  }

  async function initialiser() {
    let utilisateur = lireUtilisateurConnecte();

    if (typeof window.exigerConnexion === "function") {
      utilisateur = window.exigerConnexion("locataire");
    } else if (window.ParkSpotSession?.exigerConnexion) {
      utilisateur = window.ParkSpotSession.exigerConnexion("locataire");
    }

    if (!utilisateur) {
      afficherUtilisateurConnecte(null);
      afficherNotification("Vous devez être connecté comme locataire pour consulter vos véhicules.");
      return;
    }

    afficherUtilisateurConnecte(utilisateur);

    try {
      const donnees = await chargerDonneesLocales();
      if (!donnees) throw new Error("Impossible de charger les données locales.");

      // Accès limité aux véhicules du locataire connecté.
      const vehicules = (donnees.vehicules || []).filter((vehicule) =>
        vehicule.idLocataire === utilisateur.id &&
        stationnementActif(vehicule, donnees.dateDuJour)
      );

      if (vehicules.length === 0) {
        afficherNotification("Il n'y a pas de véhicules à afficher pour l'instant.");
        afficherListe([]);
        afficherCarte([]);
        return;
      }

      afficherNotification(`${vehicules.length} véhicule(s) stationné(s) trouvé(s).`);
      afficherListe(vehicules);
      afficherCarte(vehicules);
      afficherUtilisateurConnecte(utilisateur);
    } catch (erreur) {
      afficherNotification("Une erreur est survenue lors du chargement des véhicules.");
      console.error(erreur);
    }
  }

  function afficherUtilisateurConnecte(utilisateur) {
    const libelle = document.querySelector(".vehicules-fil");
    if (!libelle) return;

    if (utilisateur?.nom) {
      libelle.textContent = `Tableau de bord de ${utilisateur.nom}`;
      return;
    }

    libelle.textContent = "Tableau de bord";
  }

  async function simulerConnexion(nomJeu) {
    try {
      const reponse = await fetch(`data/${nomJeu}.json`);
      if (!reponse.ok) {
        throw new Error(`Impossible de charger les données ${nomJeu} (${reponse.status}).`);
      }

      const donnees = await reponse.json();
      const utilisateur = donnees.utilisateurs.find((personne) =>
        personne.role === "locataire"
      );

      if (!utilisateur) {
        throw new Error(`Aucun locataire trouvé dans les données ${nomJeu}.`);
      }

      localStorage.setItem("parkspot_donnees", JSON.stringify(donnees));
      localStorage.setItem("parkspot_session", utilisateur.id);
      location.reload();
    } catch (erreur) {
      afficherNotification(`La simulation de données ${nomJeu} n'a pas pu être chargée.`);
      console.error(erreur);
    }
  }

  function ajouterBoutonsSimulation() {
    const titre = document.querySelector("main h1");
    if (!titre) return;

    const boutons = [
      { id: "connexion-normale", texte: "Se connecter normalement", jeu: "normal" },
      { id: "connexion-erreurs", texte: "Tester les données erronées", jeu: "erreurs" },
      { id: "connexion-limites", texte: "Tester les données limites", jeu: "limites" }
    ];

    const conteneur = document.createElement("div");
    conteneur.id = "boutons-simulation";

    boutons.forEach(({ id, texte, jeu }) => {
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.id = id;
      bouton.textContent = texte;
      bouton.addEventListener("click", () => simulerConnexion(jeu));
      conteneur.append(bouton);
    });

    titre.insertAdjacentElement("afterend", conteneur);
  }

  function utilisateurPeutVoirVehicules(utilisateur) {
    return Boolean(utilisateur && utilisateur.role === "locataire");
  }

  function vehiculesDuLocataire(donnees, utilisateur, dateDuJour) {
    if (!utilisateurPeutVoirVehicules(utilisateur) || !donnees) return [];

    const dateReference = dateDuJour || donnees.dateDuJour;
    return (donnees.vehicules || []).filter((vehicule) =>
      vehicule.idLocataire === utilisateur.id &&
      stationnementActif(vehicule, dateReference)
    );
  }

  const apiVehicules = {
    utilisateurPeutVoirVehicules,
    stationnementActif,
    vehiculesDuLocataire,
    lireUtilisateurConnecte,
    lireDonneesLocales,
    afficherUtilisateurConnecte
  };

  if (typeof window !== "undefined") {
    window.ParkSpotVehicules = apiVehicules;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = apiVehicules;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      ajouterBoutonsSimulation();
      initialiser();
    });
  }
})();
