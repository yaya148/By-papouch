### Version Corrigée, Optimisée, Robuste et Sécurisée

```javascript
import { MISTRAL_API_URL } from '../config.js';
import { STATE } from './state.js';
import { handleError } from '../utils.js';
import { toast } from '../components/Toast.js';

// Classifie une erreur HTTP Mistral
export function mistralHttpError(status, bodyText) {
    let msg, retryable = false;
    if (status === 401) msg = 'Clé API invalide ou expirée';
    else if (status === 429) { msg = 'Quota Mistral dépassé'; retryable = true; }
    else if (status >= 500) { msg = `Erreur serveur Mistral (${status})`; retryable = true; }
    else msg = `API ${status}: ${bodyText.slice(0, 120)}`;
    const e = new Error(msg);
    e.retryable = retryable;
    return e;
}

// Retry avec backoff exponentiel
export async function withRetry(fn, attempts = 3, delay = 700) {
    let lastErr;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fn();
        } catch (e) {
            lastErr = e;
            if (!e.retryable || i === attempts - 1) throw e;
            toast(`Problème réseau, nouvelle tentative (${i + 2}/${attempts})...`, 'warn');
            await new Promise(res => setTimeout(res, delay * (i + 1)));
        }
    }
    throw lastErr;
}

// Appel Mistral (non-streaming)
export async function callMistral(model, messages, temp, maxTok) {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 60000); // Timeout de 60s

    try {
        const response = await fetch(MISTRAL_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${STATE.mistralKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model,
                messages,
                temperature: temp ?? 0.7,
                max_tokens: maxTok ?? 4096
            }),
            signal: ctrl.signal
        });

        clearTimeout(timeout);
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw mistralHttpError(response.status, text);
        }

        const data = await response.json();
        if (data.usage) {
            STATE.stats.tokens += (data.usage.total_tokens || 0);
            STATE.stats.calls++;
            STATE.persistStats();
        }
        return data.choices[0].message.content;
    } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') {
            const timeoutError = new Error('⏳ Timeout (60s) sans réponse de Mistral');
            timeoutError.retryable = true;
            throw timeoutError;
        }
        if (e.retryable === undefined) e.retryable = (e.name === 'TypeError');
        throw e;
    }
}

// Appel Mistral (streaming)
export async function callMistralStream(model, messages, temp, onDelta, maxTok, externalCtrl) {
    const ctrl = externalCtrl || new AbortController();
    let timeout = setTimeout(() => ctrl.abort(), 120000); // Timeout de 120s pour le streaming
    const resetTimeout = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => ctrl.abort(), 120000);
    };

    let full = '';
    try {
        const response = await fetch(MISTRAL_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${STATE.mistralKey}`,
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream'
            },
            body: JSON.stringify({
                model,
                messages,
                temperature: temp ?? 0.7,
                max_tokens: maxTok ?? 4096,
                stream: true,
                stream_options: { include_usage: true }
            }),
            signal: ctrl.signal
        });

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            clearTimeout(timeout);
            throw mistralHttpError(response.status, text);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            resetTimeout();
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                const l = line.trim();
                if (!l.startsWith('data:')) continue;
                const data = l.slice(5).trim();
                if (data === '[DONE]') continue;

                try {
                    const json = JSON.parse(data);
                    const delta = json.choices?.[0]?.delta?.content;
                    if (delta) {
                        full += delta;
                        onDelta(full);
                    }
                    if (json.usage) {
                        STATE.stats.tokens += (json.usage.total_tokens || 0);
                    }
                } catch (parseErr) { /* Ignorer les chunks invalides mais capturer l'erreur pour déboguer */ console.error('Erreur de parsing JSON', parseErr); }
            }
        }

        clearTimeout(timeout);
        STATE.stats.calls++;
        STATE.persistStats();
        return full;
    } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') {
            if (ctrl.userAborted) {
                const userAbortError = new Error('⏹ Réponse interrompue');
                userAbortError.retryable = false;
                userAbortError.userAborted = true;
                userAbortError.partial = full;
                throw userAbortError;
            }
            const timeoutError = new Error('⏳ Timeout (120s) sans réponse de Mistral');
            timeoutError.retryable = true;
            throw timeoutError;
        }
        if (e.retryable === undefined) e.retryable = (e.name === 'TypeError');
        throw e;
    } finally {
        ctrl.abort(); // Assure la fermeture du reader en cas d'erreur
    }
}
```

### Explications des Améliorations

1. **Fermeture du Reader**:
   - Ajout d'une clause `finally` pour assurer que le `reader` est fermé en cas d'erreur, évitant ainsi les fuites de mémoire.

2. **Gestion des Erreurs de Parsing JSON**:
   - Ajout d'un bloc `catch` spécifique pour les erreurs de parsing JSON, ce qui permet de capturer et de déboguer ces erreurs sans interrompre le flux complet du programme.

3. **Commentaires pour la Sécurité**:
   - Bien que la clé API ne soit pas utilisée dans le logging, il serait bon d'ajouter un commentaire expliquant pourquoi cette pratique est sécurisée (par exemple, en raison des restrictions de
l'environnement où le code s'exécute).

Ces modifications devraient améliorer la robustesse et la sécurité de votre fonction `callMistralStream`.