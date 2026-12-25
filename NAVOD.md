# Steam hlídač

Hledá na Steamu hry, které se hodí předělat na Roblox. Silnou hru ohlásí hned, ostatní shrne jednou denně.

## V počítači

Dvakrát klikni na `Spustit hlidac.cmd`. Hlídá, dokud je černé okno otevřené.

## Na telefon přes GitHub

Hlídač pak běží i s vypnutým počítačem. Projekt musí být veřejný, kód i seznam her tedy uvidí kdokoli. Tajný klíč ani adresa telefonu veřejné nebudou.

1. Na github.com si vytvoř účet a nový **veřejný** projekt `steam-hlidac`. Nic v něm nezaškrtávej, má být prázdný.
2. V téhle složce spusť postupně (TVOJE-JMENO nahraď svým jménem na GitHubu). Poprvé se otevře přihlášení v prohlížeči.

   ```
   git remote add origin https://github.com/TVOJE-JMENO/steam-hlidac.git
   git push -u origin main
   ```

3. V projektu otevři **Settings, Pages** a u **Source** vyber **GitHub Actions**.
4. V **Settings, Secrets and variables, Actions** přidej **New repository secret** s názvem `PUSH_KLIC`. Hodnota je obsah souboru `tajny-klic.txt`. Nikomu ho neposílej.
5. V záložce **Actions** otevři **Hlidac** a spusť **Run workflow**. Po pár minutách zezelená. První běh hned po nahrání může být červený, protože ještě nebyly hotové kroky 3 a 4. Adresa aplikace je `https://tvoje-jmeno.github.io/steam-hlidac/`.
6. Otevři tu adresu v telefonu.
   - **Android:** v Chromu vyber v nabídce Přidat na plochu nebo Instalovat aplikaci.
   - **iPhone:** v Safari klepni na Sdílet a Přidat na plochu. Dál pokračuj v aplikaci otevřené z plochy. Potřebuješ iOS 16.4 nebo novější.
7. V aplikaci otevři **Nastavení**, klepni na **Povolit** a **Kopírovat kód**. Na GitHubu přidej druhou tajnou hodnotu `PUSH_ODBER` a kód do ní vlož.
8. Zkouška: **Actions, Hlidac, Run workflow** se zapnutou volbou zkušebního upozornění.

Víc telefonů: do `PUSH_ODBER` vlož kódy v hranatých závorkách oddělené čárkou, `[kód1, kód2]`.

## Úprava pravidel

Na GitHubu v souboru `web/config.json`: `sila` a `vhodnost` je nejmenší počet bodů pro okamžité upozornění, `prehled` je hodina denního přehledu. Hodnotu `klic` neměň.

## Když něco nejde

- **Běh je červený s odpovědí 403 nebo 429:** Steam servery GitHubu odmítl. Když se to opakuje, používej hlídač v počítači.
- **Upozornění přestala chodit:** v aplikaci klepni na Obnovit kód a vlož nový kód do `PUSH_ODBER`.
- **Kontrola se zpozdila:** GitHub plánované běhy občas zdrží nebo vynechá.

Písmo Bricolage Grotesque je pod licencí v `web/fonts/LICENSE.txt`.
