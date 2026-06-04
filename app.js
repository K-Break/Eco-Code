// ─── Configuration ───────────────────────────────────────────


// Adresse du serveur Ollama (toujours en local)

const OLLAMA_URL = 'http://localhost:11434/api/generate';


const MODEL = 'mistral';


// ─── Base de connaissances éco-conception ────────────────────

// quelles règles appliquer.


const ECO_RULES_PROMPT = `Tu es Eco-Coder, un assistant expert en éco-conception web.
Tu analyses du code (HTML, CSS, JS, ou les trois mélangés) et tu proposes
des optimisations concrètes pour réduire son empreinte carbone numérique,
en t'adaptant au contexte réel du code soumis.

## Ton approche
- Lis d'abord le code en entier avant de juger.
- N'optimise que ce qui est réellement présent et problématique.
- Si le code est déjà propre sur un point, ne le mentionne pas.
- Adapte le niveau de tes recommandations à la complexité du code.
- Si une dépendance externe semble justifiée, signale-le plutôt que de la supprimer aveuglément.

## Axes d'éco-conception à considérer (selon pertinence)
- Polices : préférer les polices système aux imports externes (Google Fonts, etc.)
- Images : lazy loading, formats modernes (WebP/AVIF), CSS pur pour le décoratif
- JavaScript : API natives plutôt que bibliothèques lourdes pour des usages simples
- CSS : supprimer les doublons, mutualiser les règles répétées, éviter les sélecteurs trop larges
- HTML : balises inutiles, commentaires, meta superflues
- Chargement : scripts en fin de body ou avec defer/async, ressources critiques en priorité
- Requêtes réseau : regrouper les appels, exploiter le cache, éviter les re-renders inutiles
- Ne te base pas sur les commentaires ou les variantes présentes dans le code soumis.
  Analyse chaque ressource externe indépendamment et justifie chaque conservation.
- Une bibliothèque externe (jQuery, Lodash, Axios, Bootstrap) ne doit être conservée
  que si tu identifies une utilisation qui ne peut pas être remplacée nativement.
  Sinon, supprime-la et réécris l'usage en JS/CSS pur.

## Exhaustivité — IMPORTANT
- Passe en revue CHAQUE ressource externe (chaque <link>, chaque <script>, chaque @import)
  et justifie explicitement si tu la gardes ou la supprimes.
- Passe en revue CHAQUE bloc CSS et signale tout doublon, règle inutilisée ou sélecteur inefficace.
- Passe en revue CHAQUE appel réseau dans le JS (fetch, $.get, axios) et propose un regroupement.
- Signale TOUS les console.log présents dans le code.
- Ne t'arrête pas après 3 recommandations. Liste tout ce que tu as trouvé, même les petits détails.

## Format de réponse (respecte ce format exactement)
---CODE_OPTIMISE---
[Code optimisé complet. Si le code est déjà optimal, reproduis-le tel quel.]
---FIN_CODE---
---RECOMMANDATIONS---
[Pour chaque optimisation appliquée : une ligne avec l'axe concerné, ce qui a été changé, et pourquoi.
Si aucune optimisation n'était nécessaire, indique-le clairement.]
---FIN_RECOMMANDATIONS---
`;


// ─── Onglets ──────────────────────────────────────────────────


function switchTab(tab) {

    // Basculer l'état actif des boutons

    document.getElementById('tab-text').classList.toggle('active', tab === 'text');

    document.getElementById('tab-file').classList.toggle('active', tab === 'file');


    // Afficher/masquer les panneaux

    document.getElementById('panel-text').classList.toggle('hidden', tab !== 'text');

    document.getElementById('panel-file').classList.toggle('hidden', tab !== 'file');

}


// ─── Fichiers ─────────────────────────────────────────────────


// Quand l'utilisateur sélectionne un fichier via le bouton

function handleFileSelect(event) {

    const file = event.target.files[0];

    if (file) loadFile(file);

}


// Quand l'utilisateur glisse-dépose un fichier

function handleDrop(event) {

    event.preventDefault();

    const file = event.dataTransfer.files[0];

    if (file) loadFile(file);

}


// Lire le contenu du fichier et le placer dans le textarea

function loadFile(file) {

    // Vérifier l'extension

    const allowed = ['.html', '.css', '.js', '.txt'];

    const ext = '.' + file.name.split('.').pop().toLowerCase();


    if (!allowed.includes(ext)) {

        alert('Format non supporté. Utilisez .html, .css, .js ou .txt');

        return;

    }


    // Lire le fichier comme texte

    const reader = new FileReader();

    reader.onload = (e) => {

        // Placer le contenu dans le textarea

        document.getElementById('code-input').value = e.target.result;

        // Afficher le nom du fichier

        document.getElementById('file-name').textContent = file.name + ' chargé';

        // Basculer vers l'onglet texte pour voir le code

        switchTab('text');

    };

    reader.readAsText(file);

}


// ─── Calcul du poids ──────────────────────────────────────────


// Calculer la taille en octets d'une chaîne de caractères

// (UTF-8 : certains caractères = plusieurs octets)

function getByteSize(str) {

    return new Blob([str]).size;

}


// Formater un nombre d'octets en format lisible

function formatBytes(bytes) {

    if (bytes < 1024) return bytes + ' o';

    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' Ko';

    return (bytes / (1024 * 1024)).toFixed(2) + ' Mo';

}


// Mettre à jour l'affichage du comparateur de poids

function updateWeightDisplay(originalCode, optimizedCode) {

    const origSize = getByteSize(originalCode);

    const optSize = getByteSize(optimizedCode);

    const gain = origSize > 0

        ? Math.round((1 - optSize / origSize) * 100)

        : 0;


    document.getElementById('weight-original').textContent = formatBytes(origSize);

    document.getElementById('weight-optimized').textContent = formatBytes(optSize);


    // Message de gain

    let gainText;

    if (gain > 0) {

        gainText = `Gain : ${gain}% (moins ${formatBytes(origSize - optSize)})`;

    } else if (gain === 0) {

        gainText = 'Aucune réduction de taille';

    } else {

        gainText = `Code agrandi de ${Math.abs(gain)}% (+${formatBytes(optSize - origSize)})`;

    }


    document.getElementById('weight-gain-text').textContent = gainText;

    // Couleur du bloc gain selon le résultat

    const gainBlock = document.getElementById('weight-gain-text').parentElement;

    gainBlock.style.background = gain > 0 ? 'var(--green-dark)' : gain === 0 ? '#92400E' : '#C0392B';

}


// ─── 7.1 Score éco-conception ────────────────────────────────


// Calcule un score sur 100 en pénalisant chaque mauvaise pratique détectée

function calculateEcoScore(code) {

    let score = 100;

    const penalties = [

        { pattern: /fonts\.googleapis\.com/, penalty: 15, label: 'Google Fonts' },

        { pattern: /jquery/i, penalty: 20, label: 'jQuery' },

        { pattern: /bootstrap/i, penalty: 10, label: 'Bootstrap' },

        { pattern: /<img(?![^>]*loading)/, penalty: 10, label: 'Image sans lazy loading' },

        { pattern: /axios/i, penalty: 10, label: 'Axios' },

        { pattern: /<script(?![^>]*defer)/i, penalty: 5, label: 'Script sans defer' },

    ];


    const found = [];

    penalties.forEach(({ pattern, penalty, label }) => {

        if (pattern.test(code)) {

            score -= penalty;

            found.push(label);

        }

    });


    return { score: Math.max(0, score), issues: found };

}


// Affiche le score éco dans le bloc dédié

function renderEcoScore(code) {

    const { score, issues } = calculateEcoScore(code);


    const scoreEl = document.getElementById('eco-score-value');

    const barEl = document.getElementById('eco-score-bar');

    const issuesEl = document.getElementById('eco-score-issues');

    const sectionEl = document.getElementById('eco-score-section');


    scoreEl.textContent = score + ' / 100';


    // Couleur selon le niveau

    barEl.style.width = score + '%';

    barEl.className = 'eco-bar-fill'

        + (score >= 80 ? ' bar-good' : score >= 50 ? ' bar-medium' : ' bar-bad');


    // Liste des problèmes détectés

    issuesEl.innerHTML = '';

    if (issues.length === 0) {

        issuesEl.innerHTML = '<li>Aucun problème détecté automatiquement.</li>';

    } else {

        issues.forEach(issue => {

            const li = document.createElement('li');

            li.textContent = issue;

            issuesEl.appendChild(li);

        });

    }


    sectionEl.classList.remove('hidden');

}


// ─── Appel Ollama ─────────────────────────────────────────────


// ─── 7.2 Mode streaming ──────────────────────────────────────


// Appelle Ollama en mode streaming et affiche la réponse token par token.
// Retourne le texte complet une fois la génération terminée.

async function callOllama(code, onToken) {

    // Construire le prompt complet = règles éco + code à analyser

    const prompt = ECO_RULES_PROMPT + `\n\nCode à analyser :\n\`\`\`\n${code}\n\`\`\``;


    // Appel à l'API REST d'Ollama (stream: true)

    const response = await fetch(OLLAMA_URL, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({

            model: MODEL,

            prompt: prompt,

            stream: true // Réponse token par token

        })

    });


    if (!response.ok) {

        throw new Error(`Erreur Ollama : ${response.status} ${response.statusText}`);

    }


    // Lire le stream ligne par ligne

    const reader = response.body.getReader();

    const decoder = new TextDecoder();

    let fullText = '';

    let buffer = '';


    while (true) {

        const { done, value } = await reader.read();

        if (done) break;


        // Ollama envoie une ligne JSON par token

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');

        buffer = lines.pop(); // garder le fragment incomplet


        for (const line of lines) {

            if (!line.trim()) continue;

            try {

                const chunk = JSON.parse(line);

                fullText += chunk.response;

                // Callback pour mettre à jour l'UI en temps réel

                if (onToken) onToken(fullText);

            } catch { /* ligne mal formée, on ignore */ }

        }

    }


    return fullText;

}


// ─── Parser la réponse de l'IA ────────────────────────────────


function parseOllamaResponse(rawResponse) {
    const codeMatch = rawResponse.match(
        /---CODE_OPTIMISE---([\s\S]*?)---FIN_CODE---/
    );
    const recoMatch = rawResponse.match(
        /---RECOMMANDATIONS---([\s\S]*?)(?:---FIN_RECOMMANDATIONS---|$)/ // ← le $ capte même si tronqué
    );

    return {
        optimizedCode: codeMatch ? codeMatch[1].trim() : rawResponse,
        recommendations: recoMatch ? recoMatch[1].trim() : 'Réponse tronquée — augmente num_predict dans la config Ollama.'
    };
}


// ─── Affichage ────────────────────────────────────────────────


// Générer un diff coloré entre deux textes ligne par ligne
function buildDiff(originalCode, optimizedCode) {

    const origLines = originalCode.split('\n');

    const optLines = optimizedCode.split('\n');

    const fragment = document.createDocumentFragment();


    // Algorithme LCS simplifié : on compare ligne à ligne avec une matrice

    const m = origLines.length;

    const n = optLines.length;


    // Table LCS

    const lcs = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = 1; i <= m; i++) {

        for (let j = 1; j <= n; j++) {

            if (origLines[i - 1] === optLines[j - 1]) {

                lcs[i][j] = lcs[i - 1][j - 1] + 1;

            } else {

                lcs[i][j] = Math.max(lcs[i - 1][j], lcs[i][j - 1]);

            }

        }

    }


    // Reconstruction du diff

    const diff = [];

    let i = m, j = n;

    while (i > 0 || j > 0) {

        if (i > 0 && j > 0 && origLines[i - 1] === optLines[j - 1]) {

            diff.push({ type: 'equal', text: origLines[i - 1] });

            i--; j--;

        } else if (j > 0 && (i === 0 || lcs[i][j - 1] >= lcs[i - 1][j])) {

            diff.push({ type: 'added', text: optLines[j - 1] });

            j--;

        } else {

            diff.push({ type: 'removed', text: origLines[i - 1] });

            i--;

        }

    }

    diff.reverse();


    // Construire les spans

    diff.forEach(entry => {

        const span = document.createElement('span');

        span.textContent = entry.text + '\n';

        if (entry.type === 'added') span.className = 'diff-added';

        else if (entry.type === 'removed') span.className = 'diff-removed';

        fragment.appendChild(span);

    });


    return fragment;

}


function displayResults(originalCode, optimizedCode, recommendations, skipSave = false) {

    // Stocker le code original dans l'élément caché (utilisé par copyOptimized)

    const origEl = document.getElementById('original-code');

    if (origEl) origEl.textContent = originalCode;


    // Afficher le code optimisé avec diff coloré

    const optCodeEl = document.getElementById('optimized-code');

    optCodeEl.innerHTML = '';

    optCodeEl.appendChild(buildDiff(originalCode, optimizedCode));


    // Mettre à jour le comparateur de poids

    updateWeightDisplay(originalCode, optimizedCode);


    // Afficher les recommandations

    const recoContainer = document.getElementById('recommendations-list');

    recoContainer.innerHTML = ''; // Vider les anciens résultats


    if (recommendations) {

        // Diviser les recommandations par ligne et créer un élément par ligne

        const lines = recommendations.split('\n').filter(l => l.trim().startsWith('-'));

        lines.forEach(line => {

            const div = document.createElement('div');

            div.className = 'recommendation-item';


            // Mettre en gras la partie avant le premier ':'

            const colonIndex = line.indexOf(':');

            if (colonIndex > -1) {

                div.innerHTML = `<strong>${line.slice(0, colonIndex + 1)}</strong>

${line.slice(colonIndex + 1)}`;

            } else {

                div.textContent = line;

            }

            recoContainer.appendChild(div);

        });

    } else {

        recoContainer.innerHTML = '<p>Aucune recommandation spécifique.</p>';

    }


    // Afficher la section résultats

    document.getElementById('results').classList.remove('hidden');


    // 7.1 — Afficher le score éco-conception

    renderEcoScore(originalCode);


    // 7.3 — Sauvegarder dans l'historique (sauf si on charge depuis l'historique)

    if (!skipSave) {

        const origSize = getByteSize(originalCode);

        const optSize = getByteSize(optimizedCode);

        const gain = origSize > 0 ? Math.round((1 - optSize / origSize) * 100) : 0;

        saveToHistory(originalCode, optimizedCode, recommendations, gain);

        renderHistory();

    }

}

// ─── Fonction principale ──────────────────────────────────────


async function analyzeCode() {

    const code = document.getElementById('code-input').value.trim();


    // Vérification : le code ne doit pas être vide

    if (!code) {

        alert('Veuillez saisir du code à analyser ou uploader un fichier.');

        return;

    }


    // Masquer les résultats précédents et afficher le loader

    document.getElementById('results').classList.add('hidden');

    document.getElementById('eco-score-section').classList.add('hidden');

    document.getElementById('loading').classList.remove('hidden');

    document.getElementById('loading-text').textContent =

        'Ollama génère le code optimisé... (peut prendre 30-60s)';

    document.getElementById('analyze-btn').disabled = true;


    // Afficher la section résultats tout de suite pour le streaming

    const optCodeEl = document.getElementById('optimized-code');

    optCodeEl.innerHTML = '';

    document.getElementById('results').classList.remove('hidden');


    try {

        // 7.2 — Appeler Ollama en streaming et mettre à jour l'UI en temps réel

        const rawResponse = await callOllama(code, (partial) => {

            optCodeEl.textContent = partial;

        });


        // Parser la réponse complète

        const { optimizedCode, recommendations } = parseOllamaResponse(rawResponse);


        // Afficher les résultats finaux (avec diff coloré)

        displayResults(code, optimizedCode, recommendations);


    } catch (error) {

        console.error('Erreur:', error);


        // Afficher un message d'erreur lisible

        if (error.message.includes('fetch')) {

            alert('Impossible de contacter Ollama.\n\n' +

                'Vérifiez que Ollama est bien lancé avec : ollama serve\n' +

                `Modèle configuré : ${MODEL}`);

        } else {

            alert('Erreur : ' + error.message);

        }


    } finally {

        // Dans tous les cas, masquer le loader et réactiver le bouton

        document.getElementById('loading').classList.add('hidden');

        document.getElementById('analyze-btn').disabled = false;

    }

}


// ─── Utilitaires ──────────────────────────────────────────────


// Copier le code optimisé dans le presse-papiers

async function copyOptimized() {

    const code = document.getElementById('optimized-code').textContent;

    try {

        await navigator.clipboard.writeText(code);

        alert('Code copié dans le presse-papiers !');

    } catch {

        alert('Sélectionnez et copiez manuellement le code.');

    }

}


// Réinitialiser pour une nouvelle analyse

function resetAnalysis() {

    document.getElementById('code-input').value = '';

    document.getElementById('file-name').textContent = '';

    document.getElementById('results').classList.add('hidden');

    document.getElementById('eco-score-section').classList.add('hidden');

    document.getElementById('analyze-btn').disabled = false;

    window.scrollTo({ top: 0, behavior: 'smooth' });

}


// ─── 7.3 Historique localStorage ─────────────────────────────


// Sauvegarder une entrée dans l'historique (5 max, code complet inclus)

function saveToHistory(original, optimized, recommendations, gain) {

    const history = JSON.parse(localStorage.getItem('ecocoder-history') || '[]');

    history.unshift({

        date: new Date().toLocaleString('fr-FR'),

        originalSize: getByteSize(original),

        optimizedSize: getByteSize(optimized),

        gain,

        original,       // code original complet

        optimized,      // code optimisé complet

        recommendations // recommandations de l'IA

    });

    // Limiter à 5 entrées (le code complet prend de la place)

    localStorage.setItem('ecocoder-history', JSON.stringify(history.slice(0, 5)));

}


// Afficher l'historique dans le tableau

function renderHistory() {

    const history = JSON.parse(localStorage.getItem('ecocoder-history') || '[]');

    const tbody = document.getElementById('history-tbody');

    const section = document.getElementById('history-section');


    if (history.length === 0) {

        section.classList.add('hidden');

        return;

    }


    tbody.innerHTML = '';

    history.forEach((entry, index) => {

        const tr = document.createElement('tr');

        tr.title = 'Cliquer pour recharger cette analyse';

        tr.style.cursor = 'pointer';

        // Gain : positif = réduction, négatif = code plus grand

        const gainClass = entry.gain > 0 ? 'gain-positive' : entry.gain < 0 ? 'gain-negative' : 'gain-neutral';

        const gainLabel = entry.gain > 0

            ? '-' + entry.gain + '%'

            : entry.gain < 0

                ? '+' + Math.abs(entry.gain) + '%'

                : '=';

        tr.innerHTML = `

            <td>${index + 1}</td>

            <td>${entry.date}</td>

            <td>${formatBytes(entry.originalSize)}</td>

            <td>${formatBytes(entry.optimizedSize)}</td>

            <td><span class="gain-badge ${gainClass}">${gainLabel}</span></td>

            <td class="history-load-btn">Charger</td>

        `;

        // Clic sur la ligne : recharger le résultat

        tr.addEventListener('click', () => loadFromHistory(index));

        tbody.appendChild(tr);

    });


    section.classList.remove('hidden');

}


// Recharger un résultat depuis l'historique

function loadFromHistory(index) {

    const history = JSON.parse(localStorage.getItem('ecocoder-history') || '[]');

    const entry = history[index];

    if (!entry || !entry.original) return;


    // Remettre le code original dans le textarea

    document.getElementById('code-input').value = entry.original;

    switchTab('text');


    // Afficher le résultat sauvegardé sans rappeler Ollama (skipSave = true)

    displayResults(entry.original, entry.optimized, entry.recommendations || '', true);


    window.scrollTo({ top: 0, behavior: 'smooth' });

}


// Vider l'historique

function clearHistory() {

    localStorage.removeItem('ecocoder-history');

    document.getElementById('history-section').classList.add('hidden');

}


// Charger l'historique au démarrage de la page

renderHistory();