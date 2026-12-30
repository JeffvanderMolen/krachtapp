// Een backup maken en delen of downloaden. Geeft true als dat gelukt is, false als je annuleert of het misgaat.
export async function deelBackup(ctx) {
  const { DB, P, state } = ctx;
  try {
    const b = await DB.exporteer();
    const naam = `krachtapp-backup-${P.isoDatum(new Date())}${b.versleuteld ? '-versleuteld' : ''}.json`;
    const bestand = new File([JSON.stringify(b, null, 1)], naam, { type: 'application/json' });
    if (navigator.canShare?.({ files: [bestand] })) {
      try {
        await navigator.share({ files: [bestand], title: 'Krachtapp backup' });
      } catch (e) {
        if (e.name === 'AbortError') return false; // zelf geannuleerd
        throw e;
      }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(bestand);
      a.download = naam;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    state.laatsteBackup = new Date().toISOString();
    await DB.zetInstelling('laatsteBackup', state.laatsteBackup);
    // Nog een keer vragen om blijvende opslag, nu na een tik van Jeffrey zelf.
    DB.vraagBlijvendeOpslag();
    ctx.toast('Backup gemaakt');
    return true;
  } catch (err) {
    console.error(err);
    ctx.toast('Backup maken lukte niet');
    return false;
  }
}
