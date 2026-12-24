const ROOT_FOLDER_ID = '1nBGlpaUl1J5pIeMZBqcI8_Ik97Pn9dV9';
const WEBHOOK_TOKEN = 'CHANGE_ME_BEFORE_DEPLOY';

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!WEBHOOK_TOKEN || WEBHOOK_TOKEN === 'CHANGE_ME_BEFORE_DEPLOY' || payload.token !== WEBHOOK_TOKEN) {
      return json({ ok: false, error: 'unauthorized' });
    }
    const point = payload.point || {};
    if (!point.id || !point.monitorName || !point.description) {
      return json({ ok: false, error: 'invalid point' });
    }

    const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
    const safeId = String(point.id).replace(/[^A-Za-z0-9_-]/g, '_');
    const pointFolder = root.createFolder(`${safeId} - ${safeName(point.monitorName)}`);
    const metadata = {
      id: point.id,
      monitorName: point.monitorName,
      phone: point.phone || '',
      description: point.description,
      severity: point.severity || 'medium',
      lat: point.lat,
      lng: point.lng,
      createdAt: point.createdAt,
      photosCount: Array.isArray(point.photos) ? point.photos.length : 0,
      driveFolderId: pointFolder.getId(),
      driveFolderUrl: `https://drive.google.com/drive/folders/${pointFolder.getId()}`
    };
    pointFolder.createFile(`${safeId}.json`, JSON.stringify(metadata, null, 2), MimeType.PLAIN_TEXT);

    const photos = Array.isArray(point.photos) ? point.photos : [];
    const photoUrls = [];
    photos.forEach((photo, index) => {
      const dataUrl = typeof photo === 'string' ? photo : photo && photo.src;
      const match = String(dataUrl).match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
      if (!match) return;
      const extension = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const bytes = Utilities.base64Decode(match[2]);
      const mime = extension === 'jpg' ? MimeType.JPEG : extension === 'png' ? MimeType.PNG : 'image/webp';
      const phase = typeof photo === 'object' && photo ? safeName(photo.phaseLabel || photo.phase || '') : '';
      const suffix = phase ? `-${phase}` : '';
      const file = pointFolder.createFile(Utilities.newBlob(bytes, mime, `${safeId}-${index + 1}${suffix}.${extension}`));
      photoUrls.push({ index: index, url: file.getUrl() });
    });

    return json({ ok: true, folderId: pointFolder.getId(), folderUrl: `https://drive.google.com/drive/folders/${pointFolder.getId()}`, photoUrls: photoUrls });
  } catch (error) {
    return json({ ok: false, error: String(error && error.message || error) });
  }
}

function safeName(value) {
  return String(value || 'monitor').replace(/[\\/:*?"<>|#%{}]/g, '_').slice(0, 80);
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
