import { execFile } from 'node:child_process';
// Upozorneni ve Windows. Texty jdou pres promenne prostredi, aby nesly spustit jako prikaz.
export function toast(title, text, url) {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, detail: 'není Windows' });
  const ps = `$ErrorActionPreference='Stop'
[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime]
function Protect-Text($s){[Security.SecurityElement]::Escape($s)}
$x=New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast activationType="protocol" launch="'+(Protect-Text $env:H_URL)+'"><visual><binding template="ToastGeneric"><text>'+(Protect-Text $env:H_TITLE)+'</text><text>'+(Protect-Text $env:H_TEXT)+'</text></binding></visual></toast>')
$n=[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe')
$n.Show((New-Object Windows.UI.Notifications.ToastNotification $x))
Write-Output $n.Setting`;
  return new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')],
    { env: { ...process.env, H_TITLE: title, H_TEXT: text, H_URL: url }, windowsHide: true, timeout: 20000 },
    (e, out) => res({ ok: !e && out.trim() === 'Enabled', detail: e ? 'chyba PowerShellu' : out.trim() })));
}
