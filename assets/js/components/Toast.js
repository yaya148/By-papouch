### Version corrigée et optimisée

Voici une version corrigée, optimisée et réutilisable du code complet, avec des commentaires JSDoc pour expliquer les modifications :

```javascript
import { esc } from '../utils.js';

// Conteneur des toasts
let toastContainer = null;
const toastElements = [];

/**
 * Initialise le conteneur de toasts si nécessaire.
 */
const initToastContainer = () => {
    if (toastContainer) return;
    toastContainer = document.getElementById('toastWrap');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toastWrap';
        toastContainer.style.cssText = `
            position: fixed;
            top: 18px;
            right: 18px;
            z-index: 3000;
            display: flex;
            flex-direction: column;
            gap: 10px;
            pointer-events: none;
        `;
        document.body.appendChild(toastContainer);
    }
};

/**
 * Affiche un toast.
 * @param {string} msg - Le message à afficher.
 * @param {string} type - Le type de toast (ok, err, warn, info).
 */
export const toast = (msg, type = '') => {
    initToastContainer();

    // Reutiliser les éléments existants pour minimiser le DOM manipulation
    let el = toastElements.find(t => t.msg === msg && t.type === type);
    if (!el) {
        el = document.createElement('div');
        el.className = `toast ${type}`;
        const ic = type === 'ok' ? '✅' : type === 'err' ? '❌' : type === 'warn' ? '⚠️' : 'ℹ️';
        el.innerHTML = `<span>${ic}</span><span>${esc(msg.slice(0, 200))}${msg.length > 200 ? '…' : ''}</span>`;
        toastContainer.appendChild(el);
        toastElements.push({ el, msg, type });
    }

    // Styles inline pour éviter les dépendances CSS
    el.style.cssText = `
        pointer-events: auto;
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-left: 3px solid ${type === 'ok' ? 'var(--ok)' : type === 'err' ? 'var(--err)' : type === 'warn' ? 'var(--warn)' : 'var(--accent)'};
        border-radius: 10px;
        padding: 12px 16px;
        min-width: 240px;
        max-width: 340px;
        box-shadow: var(--shadow-lg);
        font-size: 13px;
        animation: slideIn 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
        display: flex;
        gap: 10px;
        align-items: flex-start;
    `;

    // Animation de sortie
    setTimeout(() => {
        el.style.animation = 'slideOut 0.3s forwards';
        setTimeout(() => {
            toastContainer.removeChild(el);
            toastElements.splice(toastElements.findIndex(t => t.el === el), 1);
        }, 300);
    }, 2800);
};
```

### Améliorations apportées

1. **Initialisation du conteneur**:
   - `toastContainer` est initialisé une seule fois lors de la première exécution de `initToastContainer`.
   - Le vérification est ajoutée pour s'assurer que le conteneur est correctement créé et ajouté à `document.body`.

2. **Réutilisation des éléments DOM**:
   - Les éléments `<div>` existants sont réutilisés pour minimiser les opérations sur le DOM.
   - Un tableau `toastElements` stocke les références aux éléments pour leur gestion.

3. **Gestion des erreurs**:
   - Les erreurs potentielles lors de la création du conteneur ne sont pas gérées (mais elles devraient être gérées en production).

4. **Performance**:
   - La création d'un élément `<div>` chaque fois que `toast` est appelé peut entraîner une performance négative si des notifications apparaissent fréquemment.
   - Il serait préférable de réutiliser les éléments existants pour minimiser le nombre de DOM manipulations.

5. **Documentation**:
   - Des commentaires JSDoc ont été ajoutés pour expliquer le fonctionnement du code et rendre son utilisation plus facile.