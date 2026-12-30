<picture>
  <img src="deploy/fleet/manage/daretech.png" alt="DaReTech" width="220">
</picture>

# DaReTech Manager

DaReTech Manager is een webapplicatie voor het beheer van Proxmox-hosts en virtuele machines. Vanuit één beheer-VM zie je hoe de hosts en beheerde machines draaien, welke softwareversie is geïnstalleerd en welke updates klaarstaan.

## Wat kun je beheren?

- **Proxmox** — koppel hosts, bekijk de belasting en maak nieuwe VM’s aan.
- **Fleet** — controleer de status, rollen en softwareversies van machines die via de manager zijn ingericht.
- **Updates** — haal een versie op uit GitHub, zet het pakket klaar en kies wanneer je het uitrolt.
- **Lokale distributie** — gebruik optioneel een updateserver om pakketten binnen het eigen netwerk beschikbaar te stellen.
- **Back-ups** — maak back-ups van de beheerde configuratie. Gebruik Proxmox voor volledige VM-back-ups.

## Aan de slag

Open de beheer-VM via HTTPS en meld je aan met je beheeraccount. Koppel vervolgens de Proxmox-host via **Proxmox-server koppelen**. Een gekoppelde host geeft inzicht in de aanwezige VM’s. Bestaande VM’s worden daarmee niet automatisch door de Fleet beheerd.

| Handleiding | Onderwerp |
| --- | --- |
| [Beheerpagina](docs/beheer-pagina.md) | Aanmelden, hosts koppelen en onderhoud uitvoeren |
| [Beheer-VM](docs/beheer-vm.md) | Machines inrichten, bijwerken en herstellen |
| [Updateserver](docs/updateserver.md) | Lokale distributie en netwerkinrichting |

## Herkomst en licentie

Deze fork van [Skipper](https://github.com/aukeboskma/Skipper) richt zich op de beheeromgeving. De repository bevat ook de oorspronkelijke runtime, voorbeelden en hulpprogramma’s. De pakketbouw gebruikt nog onderdelen daarvan. Controleer bij handmatige installatie de repository-URL in de oorspronkelijke handleidingen en scripts.

Zie [LICENSE](LICENSE) en [NOTICE](NOTICE) voor de Apache 2.0-licentie en de oorspronkelijke vermeldingen.
