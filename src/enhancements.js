// enhancements.js — Card enhancements for Crimson Scales KB
// An enhanced card is a class card whose image was edited outside the app (for example
// with enhancement stickers added in Paint 3D). The campaign manager uploads it from the
// Class Knowledge Base card display; it then replaces that card's image everywhere
// (knowledge base, deck builder, scenario view).
// Depends on: app.js (CLASS_REGISTRY, renderClassCards), campaign.js (sb, currentPlayer, IS_DEV, showToast)

const ENH_MAX_BYTES = 4 * 1024 * 1024;

function enhCardKey(card) {
  return card.id || card.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Campaign managers act as admins for enhancements
function isKbAdmin() {
  return (typeof IS_DEV !== 'undefined' && IS_DEV) || currentPlayer?.role === 'cm';
}

// Load all enhanced images and apply them onto the class card data.
async function refreshCardEnhancements() {
  const registry = window.CLASS_REGISTRY;
  if (!registry) return;

  // Reset everything to the original images first, so removals take effect too
  for (const cls of Object.values(registry)) {
    for (const card of cls.cards ?? []) {
      if (card.originalImageUrl) card.imageUrl = card.originalImageUrl;
    }
  }

  try {
    const { data, error } = await sb().from('class_card_images').select('class_id, card_id, image_url');
    if (error) throw error;
    for (const row of data ?? []) {
      const card = registry[row.class_id]?.cards?.find(c => enhCardKey(c) === row.card_id);
      if (!card) continue;
      card.originalImageUrl = card.originalImageUrl ?? card.imageUrl;
      card.imageUrl = row.image_url;
    }
  } catch (err) {
    console.warn('Could not load card enhancements:', err);
  }
  if (typeof window.renderClassCards === 'function') window.renderClassCards();
}

async function uploadEnhancedCardImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/card-image', { method: 'POST', body: formData });
  if (!res.ok) {
    let msg = 'Upload failed';
    try { msg = (await res.json()).error ?? msg; } catch (_) {}
    throw new Error(msg);
  }
  return (await res.json()).url;
}

function deleteEnhancedCardFile(url) {
  if (!url?.startsWith('/api/card-images/')) return;
  fetch(url, { method: 'DELETE' }).catch(() => {});
}

function openCardEnhanceModal(classId, card) {
  if (!isKbAdmin()) return;
  const key = enhCardKey(card);
  const original = card.originalImageUrl ?? card.imageUrl;
  const isEnhanced = !!card.originalImageUrl && card.imageUrl !== card.originalImageUrl;
  const currentUrl = isEnhanced ? card.imageUrl : null;

  const modal = document.createElement('div');
  modal.className = 'db-modal-backdrop';
  modal.id = 'enh-modal';
  modal.innerHTML = `
    <div class="db-modal">
      <div class="db-modal-header">
        <h3 class="db-modal-title">✨ Enhance — ${card.name}</h3>
        <button class="campaign-wizard-close" id="enh-close">✕</button>
      </div>
      <p class="db-modal-desc">Edit the card image outside the app (for example, add enhancement stickers in Paint 3D), then upload the edited image here. It replaces this card's image everywhere in the app.</p>
      <div style="display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin:12px 0">
        <div style="text-align:center">
          <div style="font-size:11px;color:#888;margin-bottom:4px">Original</div>
          <img src="${original}" style="width:150px;border-radius:8px">
        </div>
        <div style="text-align:center">
          <div style="font-size:11px;color:#888;margin-bottom:4px">${currentUrl ? 'Current enhanced' : 'New image'}</div>
          <img id="enh-preview" src="${currentUrl ?? ''}" style="width:150px;border-radius:8px;${currentUrl ? '' : 'visibility:hidden'}">
        </div>
      </div>
      <input type="file" id="enh-file" accept="image/png,image/jpeg,image/webp" style="width:100%;margin-bottom:8px">
      <div style="font-size:11px;color:#888">PNG, JPG or WebP, up to 4 MB. Save at the same proportions as the original card.</div>
      <div class="wizard-nav" style="margin-top:16px">
        ${currentUrl
          ? '<button class="wizard-btn wizard-btn-back" id="enh-revert">↩ Revert to original</button>'
          : '<button class="wizard-btn wizard-btn-back" id="enh-cancel">Cancel</button>'}
        <button class="wizard-btn wizard-btn-primary" id="enh-save" disabled>✓ Save enhanced image</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  document.getElementById('enh-close').addEventListener('click', close);
  document.getElementById('enh-cancel')?.addEventListener('click', close);

  const fileInput = document.getElementById('enh-file');
  const saveBtn = document.getElementById('enh-save');
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) { saveBtn.disabled = true; return; }
    if (file.size > ENH_MAX_BYTES) {
      showToast('File too large — max 4MB', true);
      fileInput.value = ''; saveBtn.disabled = true; return;
    }
    const preview = document.getElementById('enh-preview');
    preview.src = URL.createObjectURL(file);
    preview.style.visibility = 'visible';
    saveBtn.disabled = false;
  });

  saveBtn.addEventListener('click', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Uploading...';
    let url = null;
    try {
      url = await uploadEnhancedCardImage(file);
      const { error } = await sb().from('class_card_images').upsert({
        class_id: classId, card_id: key, image_url: url, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      deleteEnhancedCardFile(currentUrl); // replaced — remove the old file
      close();
      showToast('✨ Card enhanced!');
      await refreshCardEnhancements();
    } catch (err) {
      if (url) deleteEnhancedCardFile(url); // don't leave an orphan upload behind
      showToast('Enhance failed: ' + err.message, true);
      saveBtn.disabled = false;
      saveBtn.textContent = '✓ Save enhanced image';
    }
  });

  document.getElementById('enh-revert')?.addEventListener('click', async () => {
    if (!confirm(`Revert "${card.name}" to its original image? The enhanced image will be deleted.`)) return;
    try {
      const { error } = await sb().from('class_card_images').delete().eq('class_id', classId).eq('card_id', key);
      if (error) throw error;
      deleteEnhancedCardFile(currentUrl);
      close();
      showToast('Card reverted to its original image.');
      await refreshCardEnhancements();
    } catch (err) {
      showToast('Revert failed: ' + err.message, true);
    }
  });
}
