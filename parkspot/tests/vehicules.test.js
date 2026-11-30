// =============================================================
// vehicules.test.js — Tests automatisés de la fonctionnalité véhicules
// Outil intégré de Node : aucun npm.
// Lancer depuis le dossier parkspot :
//   node --test tests/vehicules.test.js
// =============================================================

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
    utilisateurPeutVoirVehicules,
    stationnementActif,
    vehiculesDuLocataire
} = require(path.join(__dirname, "..", "js", "vehicules.js"));

function chargerJeu(nom) {
    const fichier = path.join(__dirname, "..", "data", `${nom}.json`);
    return JSON.parse(fs.readFileSync(fichier, "utf8"));
}

function trouverUtilisateur(donnees, identifiant) {
    const utilisateur = donnees.utilisateurs.find((personne) =>
        personne.identifiant === identifiant
    );
    assert.ok(utilisateur, `Utilisateur absent : ${identifiant}`);
    return utilisateur;
}

// =============================================================
// Rôle et accès
// =============================================================

test("seul un compte locataire peut consulter les véhicules", () => {
    const donnees = chargerJeu("normal");
    const marie = trouverUtilisateur(donnees, "marie.t");
    const julie = trouverUtilisateur(donnees, "julie.g");

    assert.strictEqual(utilisateurPeutVoirVehicules(marie), true);
    assert.strictEqual(utilisateurPeutVoirVehicules(julie), false);
    assert.strictEqual(utilisateurPeutVoirVehicules(null), false);
});

test("un propriétaire ne reçoit aucun véhicule", () => {
    const donnees = chargerJeu("normal");
    const julie = trouverUtilisateur(donnees, "julie.g");

    assert.deepStrictEqual(vehiculesDuLocataire(donnees, julie), []);
});

// =============================================================
// Durée du stationnement
// =============================================================

test("le véhicule est actif avant sa fin de stationnement", () => {
    const vehicule = {
        stationne: true,
        finStationnement: "2026-12-03T17:00",
        latitude: 45.5371,
        longitude: -73.5102
    };

    assert.strictEqual(stationnementActif(vehicule, "2026-12-03T12:00"), true);
});

test("le véhicule est inactif à l'heure exacte de fin", () => {
    const vehicule = {
        stationne: true,
        finStationnement: "2026-12-03T17:00",
        latitude: 45.5371,
        longitude: -73.5102
    };

    assert.strictEqual(stationnementActif(vehicule, "2026-12-03T17:00"), false);
});

test("un véhicule stationné après sa fin n'est pas affiché", () => {
    const vehicule = {
        stationne: true,
        finStationnement: "2026-12-03T12:00",
        latitude: 45.5049,
        longitude: -73.5697
    };

    assert.strictEqual(stationnementActif(vehicule, "2026-12-03T12:01"), false);
});

test("les données sans stationnement ou sans coordonnées sont exclues", () => {
    const donnees = chargerJeu("erreurs");

    assert.strictEqual(stationnementActif(donnees.vehicules[1], donnees.dateDuJour), false);
    assert.strictEqual(stationnementActif(donnees.vehicules[2], donnees.dateDuJour), false);
});

// =============================================================
// Jeu normal
// =============================================================

test("normal — Marie voit seulement ses deux véhicules stationnés", () => {
    const donnees = chargerJeu("normal");
    const marie = trouverUtilisateur(donnees, "marie.t");

    const vehicules = vehiculesDuLocataire(donnees, marie);

    assert.deepStrictEqual(vehicules.map((vehicule) => vehicule.id), ["v1", "v2"]);
    assert.ok(vehicules.every((vehicule) => vehicule.idLocataire === marie.id));
});

test("normal — Karim ne voit que son propre véhicule", () => {
    const donnees = chargerJeu("normal");
    const karim = trouverUtilisateur(donnees, "karim.b");

    const vehicules = vehiculesDuLocataire(donnees, karim);

    assert.deepStrictEqual(vehicules.map((vehicule) => vehicule.id), ["v4"]);
    assert.strictEqual(vehicules[0].plaque, "J90 QRS");
});

// =============================================================
// Cas sans véhicule actif : notification attendue
// =============================================================

test("aucun véhicule actif produit une liste vide", () => {
    const donnees = chargerJeu("erreurs");
    const karim = trouverUtilisateur(donnees, "courriel.invalide");

    const vehicules = vehiculesDuLocataire(donnees, karim);

    assert.strictEqual(vehicules.length, 0);
});

test("limites — un véhicule arrive exactement à sa date limite", () => {
    const donnees = chargerJeu("limites");
    const maximilien = trouverUtilisateur(donnees, "maximilien.long");

    const vehicules = vehiculesDuLocataire(donnees, maximilien);

    assert.strictEqual(vehicules.length, 0);
});

// =============================================================
// Jeux erreurs et limites
// =============================================================

test("erreurs — les coordonnées nulles sont exclues de la carte", () => {
    const donnees = chargerJeu("erreurs");
    const karim = trouverUtilisateur(donnees, "courriel.invalide");

    const vehicules = vehiculesDuLocataire(donnees, karim);

    assert.strictEqual(vehicules.length, 0);
});

test("erreurs — Marie u4 conserve un seul véhicule actif", () => {
    const donnees = chargerJeu("erreurs");
    const marie = trouverUtilisateur(donnees, "marie.t");

    const vehicules = vehiculesDuLocataire(donnees, marie);

    assert.deepStrictEqual(vehicules.map((vehicule) => vehicule.id), ["v1"]);
});

test("limites — Li ne voit que le véhicule dont la fin est postérieure à la date", () => {
    const donnees = chargerJeu("limites");
    const li = trouverUtilisateur(donnees, "li");

    const vehicules = vehiculesDuLocataire(donnees, li);

    assert.deepStrictEqual(vehicules.map((vehicule) => vehicule.id), ["v1"]);
});

test("filtre locataire — aucune voiture d'un autre locataire ne fuit", () => {
    const donnees = chargerJeu("normal");
    const marie = trouverUtilisateur(donnees, "marie.t");

    const vehicules = vehiculesDuLocataire(donnees, marie);

    assert.strictEqual(vehicules.every((vehicule) => !vehicule.idLocataire.includes("u2") || vehicule.idLocataire === marie.id), true);
    assert.strictEqual(vehicules.every((vehicule) => vehicule.idLocataire === marie.id), true);
});
