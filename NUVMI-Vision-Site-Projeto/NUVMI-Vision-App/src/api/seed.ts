// Dados de exemplo (fictícios), copiados da demonstração NUVMI-Vision-Demo.
// Usados pela fonte de dados "mock". O servidor real não usa este arquivo.
import type { Collections, Profile, Settings } from './types';
import { seedAccessRequests, seedAudit, seedSecurityAlerts } from './seedAudit';
import { seedReportSchedules } from './seedReports';
import { seedSearches } from './seedSearch';
import { seedPlateClones, seedPlateReads, seedWatchEntries, seedWatchEvents, seedWatchHits } from './seedWatch';
import { seedMaintenances, seedNotices, seedProblems, seedServers, seedTickets } from './seedHealth';
import { seedApiKeys, seedHookDeliveries, seedIntegrationNotices, seedOrganization, seedWebhooks } from './seedOrg';

export const DEMO_DATE = "2026-12-01";
/** "Agora" da demonstração (o relógio anda a partir daqui enquanto a página está aberta). */
export const DEMO_NOW = "2026-12-01T15:45:00-03:00";

export const seedCollections: Collections = {
  "cameras": [
    {
      "id": "cam-01",
      "name": "Portaria · Entrada",
      "unit": "Residencial Aurora",
      "location": "Acesso principal",
      "status": "online",
      "scene": 0,
      "ip": "192.0.2.10",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.70712,
      "lng": -49.26688,
      "companyId": "emp-01",
      "unitId": "un-01",
      "mode": "video",
      "reference": "REF-001",
      "serial": "SN-DEMO-0001",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": true,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.10",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": 70},
      "region": "Goiânia · Sul",
      "point": "Acesso principal",
      "sense": "in",
      "tags": ["acesso de veículos", "24 h"],
      "defaultMosaic": true,
      "actions": [
        {
          "id": "act-01",
          "name": "Abrir portão",
          "method": "POST",
          "url": "https://automacao.exemplo.test/portao/abrir",
          "headerNames": [
            "Authorization"
          ],
          "body": "{\"porta\": 1}"
        }
      ],
      "publicSystems": {},
      "createdAt": "2026-07-03",
      "checksOff": [],
      "referenceAt": "2026-07-03T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-02",
      "name": "Garagem · Bloco A",
      "unit": "Residencial Aurora",
      "location": "Pavimento térreo",
      "status": "online",
      "scene": 1,
      "ip": "192.0.2.11",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.70745,
      "lng": -49.2664,
      "companyId": "emp-01",
      "unitId": "un-02",
      "mode": "video",
      "reference": "REF-002",
      "serial": "SN-DEMO-0002",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": true,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.11",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": 180},
      "region": "Goiânia · Sul",
      "point": "Pavimento térreo",
      "sense": "both",
      "tags": ["garagem"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-08-04",
      "checksOff": [],
      "referenceAt": "2026-08-04T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-03",
      "name": "Recepção · Torre 1",
      "unit": "Centro Empresarial",
      "location": "Hall de entrada",
      "status": "online",
      "scene": 2,
      "ip": "192.0.2.12",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.69845,
      "lng": -49.25602,
      "companyId": "emp-02",
      "unitId": "un-04",
      "mode": "video",
      "reference": "REF-003",
      "serial": "SN-DEMO-0003",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "p2p",
        "vendor": "Hikvision",
        "accountKeyId": "conta-demo-03",
        "serial": "DS2CD0003DEMO",
        "verificationSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-202", "city": "Goiânia", "district": "Setor Marista", "street": "Avenida dos Ipês", "number": "455", "heading": 0},
      "region": "Goiânia · Sul",
      "point": "Hall de entrada",
      "sense": null,
      "tags": ["área interna"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-09-05",
      "checksOff": [],
      "referenceAt": "2026-09-05T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-04",
      "name": "Alameda · Jardim",
      "unit": "Parque das Oliveiras",
      "location": "Área externa",
      "status": "online",
      "scene": 3,
      "ip": "192.0.2.13",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.8192,
      "lng": -49.2438,
      "companyId": "emp-03",
      "unitId": "un-07",
      "mode": "video",
      "reference": "REF-004",
      "serial": "SN-DEMO-0004",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": true,
      "ptz": true,
      "alarm": false,
      "connection": {
        "type": "onvif",
        "host": "192.0.2.13",
        "port": 80,
        "username": "nuvmi",
        "passwordSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74900-303", "city": "Aparecida de Goiânia", "district": "Jardim Oliveiras", "street": "Alameda das Oliveiras", "number": "80", "heading": 30},
      "region": "Aparecida de Goiânia",
      "point": "Área externa",
      "sense": "both",
      "tags": ["área externa"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-10-06",
      "checksOff": [],
      "referenceAt": "2026-10-06T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-05",
      "name": "Portaria · Saída",
      "unit": "Residencial Aurora",
      "location": "Acesso de veículos",
      "status": "online",
      "scene": 0,
      "ip": "192.0.2.14",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.70716,
      "lng": -49.26676,
      "companyId": "emp-01",
      "unitId": "un-01",
      "mode": "video",
      "reference": "REF-005",
      "serial": "SN-DEMO-0005",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.14",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": 250},
      "region": "Goiânia · Sul",
      "point": "Acesso de veículos",
      "sense": "out",
      "tags": ["acesso de veículos", "24 h"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-07-07",
      "checksOff": [],
      "referenceAt": "2026-07-07T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-06",
      "name": "Garagem · Bloco B",
      "unit": "Residencial Aurora",
      "location": "Subsolo 1",
      "status": "online",
      "scene": 1,
      "ip": "192.0.2.15",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.7077,
      "lng": -49.2661,
      "companyId": "emp-01",
      "unitId": "un-02",
      "mode": "video",
      "reference": "REF-006",
      "serial": "SN-DEMO-0006",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.15",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": 200},
      "region": "Goiânia · Sul",
      "point": "Subsolo 1",
      "sense": "both",
      "tags": ["garagem"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-08-08",
      "checksOff": [],
      "referenceAt": "2026-08-08T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-07",
      "name": "Recepção · Torre 2",
      "unit": "Centro Empresarial",
      "location": "Acesso de visitantes",
      "status": "online",
      "scene": 2,
      "ip": "192.0.2.16",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.69838,
      "lng": -49.25585,
      "companyId": "emp-02",
      "unitId": "un-05",
      "mode": "video",
      "reference": "REF-007",
      "serial": "SN-DEMO-0007",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": true,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "p2p",
        "vendor": "Hikvision",
        "accountKeyId": "conta-demo-07",
        "serial": "DS2CD0007DEMO",
        "verificationSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-202", "city": "Goiânia", "district": "Setor Marista", "street": "Avenida dos Ipês", "number": "455", "heading": 45},
      "region": "Goiânia · Sul",
      "point": "Acesso de visitantes",
      "sense": null,
      "tags": ["área interna"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-09-09",
      "checksOff": [],
      "referenceAt": "2026-09-09T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-08",
      "name": "Jardim · Caminho sul",
      "unit": "Parque das Oliveiras",
      "location": "Área de convivência",
      "status": "online",
      "scene": 3,
      "ip": "192.0.2.17",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.81985,
      "lng": -49.2444,
      "companyId": "emp-03",
      "unitId": "un-07",
      "mode": "video",
      "reference": "REF-008",
      "serial": "SN-DEMO-0008",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "onvif",
        "host": "192.0.2.17",
        "port": 80,
        "username": "nuvmi",
        "passwordSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74900-303", "city": "Aparecida de Goiânia", "district": "Jardim Oliveiras", "street": "Alameda das Oliveiras", "number": "80", "heading": 210},
      "region": "Aparecida de Goiânia",
      "point": "Área de convivência",
      "sense": "both",
      "tags": ["área externa"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-10-10",
      "checksOff": [],
      "referenceAt": "2026-10-10T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-09",
      "name": "Acesso · Serviço",
      "unit": "Centro Empresarial",
      "location": "Entrada lateral",
      "status": "online",
      "scene": 0,
      "ip": "192.0.2.18",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.6987,
      "lng": -49.2556,
      "companyId": "emp-02",
      "unitId": "un-04",
      "mode": "video",
      "reference": "REF-009",
      "serial": "SN-DEMO-0009",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.18",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-202", "city": "Goiânia", "district": "Setor Marista", "street": "Avenida dos Ipês", "number": "455", "heading": 300},
      "region": "Goiânia · Sul",
      "point": "",
      "sense": "in",
      "tags": ["acesso de veículos"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-07-11",
      "checksOff": [],
      "referenceAt": "2026-07-11T13:00:00.000Z",
      "retentionRequested": 90
    },
    {
      "id": "cam-10",
      "name": "Garagem · Visitantes",
      "unit": "Centro Empresarial",
      "location": "Subsolo 2",
      "status": "online",
      "scene": 1,
      "ip": "192.0.2.19",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.6989,
      "lng": -49.2562,
      "companyId": "emp-02",
      "unitId": "un-06",
      "mode": "video",
      "reference": "REF-010",
      "serial": "SN-DEMO-0010",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": true,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "push",
        "protocol": "rtmp"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-202", "city": "Goiânia", "district": "Setor Marista", "street": "Avenida dos Ipês", "number": "455", "heading": 120},
      "region": "Goiânia · Sul",
      "point": "",
      "sense": "both",
      "tags": ["garagem"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-08-12",
      "checksOff": [],
      "referenceAt": "2026-08-12T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-11",
      "name": "Portão · Fundos",
      "unit": "Parque das Oliveiras",
      "location": "Perímetro externo",
      "status": "offline",
      "scene": 3,
      "ip": "192.0.2.20",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": false,
      "lat": -16.8203,
      "lng": -49.245,
      "companyId": "emp-03",
      "unitId": "un-08",
      "mode": "video",
      "reference": "REF-011",
      "serial": "SN-DEMO-0011",
      "notes": "",
      "manufacturer": "Hikvision",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "p2p",
        "vendor": "Hikvision",
        "accountKeyId": "conta-demo-11",
        "serial": "DS2CD0011DEMO",
        "verificationSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "off",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74900-303", "city": "Aparecida de Goiânia", "district": "Jardim Oliveiras", "street": "Alameda das Oliveiras", "number": "80", "heading": 160},
      "region": "Aparecida de Goiânia",
      "point": "Perímetro externo",
      "sense": "both",
      "tags": ["área externa", "perímetro"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-09-13",
      "checksOff": [],
      "referenceAt": "2026-09-13T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-12",
      "name": "Hall · Elevadores",
      "unit": "Residencial Aurora",
      "location": "Bloco C",
      "status": "error",
      "scene": 2,
      "ip": "192.0.2.21",
      "model": "Hikvision · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": false,
      "lat": -16.7076,
      "lng": -49.2666,
      "companyId": "emp-01",
      "unitId": "un-03",
      "mode": "video",
      "reference": "REF-012",
      "serial": "SN-DEMO-0012",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": false,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "onvif",
        "host": "192.0.2.21",
        "port": 80,
        "username": "nuvmi",
        "passwordSet": true
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-02",
        "name": "Goiânia 2",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "off",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Entrada · faixa 1",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": null},
      "region": "Goiânia · Sul",
      "point": "Bloco C",
      "sense": null,
      "tags": ["área interna"],
      "defaultMosaic": true,
      "actions": [],
      "publicSystems": {},
      "createdAt": "2026-10-14",
      "checksOff": [],
      "referenceAt": "2026-10-14T13:00:00.000Z",
      "retentionRequested": null
    },
    {
      "id": "cam-13",
      "name": "Portaria · Visitantes",
      "unit": "Residencial Aurora",
      "location": "Acesso de visitantes",
      "status": "online",
      "scene": 0,
      "ip": "192.0.2.22",
      "model": "Intelbras · Demo",
      "resolution": "1920 × 1080",
      "retention": 30,
      "recording": true,
      "lat": -16.70705,
      "lng": -49.267,
      "companyId": "emp-01",
      "unitId": "un-01",
      "mode": "video",
      "reference": "REF-013",
      "serial": "SN-DEMO-0013",
      "notes": "",
      "manufacturer": "Intelbras",
      "timezone": "America/Sao_Paulo",
      "audio": true,
      "ptz": false,
      "alarm": false,
      "connection": {
        "type": "rtsp",
        "host": "192.0.2.22",
        "port": 554,
        "channel": 1,
        "username": "nuvmi",
        "passwordSet": true,
        "mainPath": "cam/realmonitor?channel=1&subtype=0",
        "subPath": "cam/realmonitor?channel=1&subtype=1"
      },
      "lan": {
        "host": "",
        "port": null,
        "customUrl": ""
      },
      "liveQuality": "sub",
      "videoServer": {
        "id": "srv-go-01",
        "name": "Goiânia 1",
        "region": "Centro-Oeste"
      },
      "recordingConfig": {
        "mode": "continuous",
        "quality": "main",
        "schedule": [
          {
            "days": [
              0,
              1,
              2,
              3,
              4,
              5,
              6
            ],
            "from": "00:00",
            "to": "23:59"
          }
        ]
      },
      "algorithms": [
        {
          "key": "plates",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "Visitantes · faixa 3",
          "health": {
            "noCaptureMinutes": 60,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "facial",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "objects",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "perimeter",
          "enabled": true,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        },
        {
          "key": "loss",
          "enabled": false,
          "source": "cloud",
          "recordsDays": 30,
          "imagesDays": 7,
          "lane": "",
          "health": {
            "noCaptureMinutes": 0,
            "schedule": [
              {
                "days": [
                  0,
                  1,
                  2,
                  3,
                  4,
                  5,
                  6
                ],
                "from": "00:00",
                "to": "23:59"
              }
            ]
          }
        }
      ],
      "address": {"cep": "74000-101", "city": "Goiânia", "district": "Setor Bueno", "street": "Rua das Acácias", "number": "1200", "heading": 95},
      "region": "Goiânia · Sul",
      "point": "Acesso principal",
      "sense": "in",
      "tags": ["acesso de veículos", "24 h"],
      "defaultMosaic": true,
      "actions": [
        {
          "id": "act-01",
          "name": "Abrir portão",
          "method": "POST",
          "url": "https://automacao.exemplo.test/portao/abrir",
          "headerNames": [
            "Authorization"
          ],
          "body": "{\"porta\": 1}"
        }
      ],
      "publicSystems": {},
      "createdAt": "2026-07-03",
      "checksOff": [],
      "referenceAt": "2026-07-03T13:00:00.000Z",
      "retentionRequested": null
    }
  ],
  "events": [
    {
      "id": "evt-001",
      "type": "person",
      "title": "Pessoa em área restrita",
      "cameraId": "cam-04",
      "time": "15:42",
      "date": "2026-12-01",
      "confidence": 97,
      "severity": "critical",
      "status": "new",
      "description": "Movimento identificado no perímetro Jardim lateral, fora do horário configurado. Evento fictício para demonstração do fluxo de atendimento.",
      "area": "Jardim lateral",
      "perimeterId": "per-01"
    },
    {
      "id": "evt-002",
      "type": "plate",
      "title": "Placa identificada",
      "cameraId": "cam-01",
      "time": "15:38",
      "date": "2026-12-01",
      "confidence": 99,
      "severity": "info",
      "status": "resolved",
      "description": "Veículo de exemplo passou pelo acesso principal. A leitura da placa é um dado de demonstração.",
      "plate": "ABC1D23",
      "area": "Entrada de veículos",
      "classification": "confirmed"
    },
    {
      "id": "evt-003",
      "type": "face",
      "title": "Pessoa não identificada",
      "cameraId": "cam-03",
      "time": "15:34",
      "date": "2026-12-01",
      "confidence": 88,
      "severity": "warning",
      "status": "new",
      "description": "Evento demonstrativo sem correspondência no cadastro fictício. Não representa uma identificação biométrica real.",
      "person": "Não identificada",
      "area": "Hall de entrada"
    },
    {
      "id": "evt-004",
      "type": "vehicle",
      "title": "Veículo no acesso",
      "cameraId": "cam-05",
      "time": "15:29",
      "date": "2026-12-01",
      "confidence": 96,
      "severity": "info",
      "status": "resolved",
      "description": "Passagem de veículo registrada no cenário de demonstração.",
      "area": "Saída de veículos",
      "classification": "confirmed"
    },
    {
      "id": "evt-005",
      "type": "loss",
      "title": "Objeto deixado no ambiente",
      "cameraId": "cam-07",
      "time": "15:21",
      "date": "2026-12-01",
      "confidence": 92,
      "severity": "warning",
      "status": "reviewing",
      "description": "Objeto permaneceu no cenário além do intervalo de exemplo. A ocorrência exige revisão humana; não comprova perda ou conduta indevida.",
      "area": "Recepção"
    },
    {
      "id": "evt-006",
      "type": "object",
      "title": "Bicicleta detectada",
      "cameraId": "cam-08",
      "time": "15:17",
      "date": "2026-12-01",
      "confidence": 95,
      "severity": "info",
      "status": "resolved",
      "description": "Bicicleta na área de convivência. Classe e confiança são valores fictícios.",
      "area": "Alameda sul",
      "perimeterId": "per-04",
      "classification": "false_positive",
      "falseReason": "Sombra"
    },
    {
      "id": "evt-007",
      "type": "plate",
      "title": "Veículo de visitante",
      "cameraId": "cam-09",
      "time": "14:56",
      "date": "2026-12-01",
      "confidence": 98,
      "severity": "info",
      "status": "resolved",
      "description": "Leitura de placa usada como exemplo do histórico OCR/LPR.",
      "plate": "DEF4G56",
      "area": "Acesso de serviço",
      "classification": "confirmed"
    },
    {
      "id": "evt-008",
      "type": "face",
      "title": "Correspondência de demonstração",
      "cameraId": "cam-03",
      "time": "14:48",
      "date": "2026-12-01",
      "confidence": 96,
      "severity": "info",
      "status": "resolved",
      "description": "Correspondência fictícia para visualizar o fluxo de análise. Nenhuma biometria real foi processada.",
      "person": "Pessoa exemplo 01",
      "area": "Hall de entrada",
      "classification": "test"
    },
    {
      "id": "evt-009",
      "type": "person",
      "title": "Pessoa no corredor",
      "cameraId": "cam-08",
      "time": "14:31",
      "date": "2026-12-01",
      "confidence": 94,
      "severity": "info",
      "status": "resolved",
      "description": "Movimento de pessoa registrado no cenário ilustrativo.",
      "area": "Jardim",
      "perimeterId": "per-01",
      "classification": "false_positive",
      "falseReason": "Animal"
    },
    {
      "id": "evt-010",
      "type": "object",
      "title": "Objeto em zona monitorada",
      "cameraId": "cam-02",
      "time": "14:08",
      "date": "2026-12-01",
      "confidence": 91,
      "severity": "info",
      "status": "resolved",
      "description": "Exemplo de detecção de objeto na garagem.",
      "area": "Garagem A",
      "perimeterId": "per-04",
      "classification": "confirmed"
    },
    {
      "id": "evt-011",
      "type": "loss",
      "title": "Permanência prolongada de objeto",
      "cameraId": "cam-07",
      "time": "13:47",
      "date": "2026-12-01",
      "confidence": 90,
      "severity": "info",
      "status": "resolved",
      "description": "Ocorrência demonstrativa revisada. O sistema organiza evidências para avaliação, sem atribuir intenção.",
      "area": "Recepção",
      "classification": "confirmed"
    },
    {
      "id": "evt-012",
      "type": "plate",
      "title": "Entrada de veículo",
      "cameraId": "cam-01",
      "time": "13:22",
      "date": "2026-12-01",
      "confidence": 97,
      "severity": "info",
      "status": "resolved",
      "description": "Placa fictícia para consulta por período e câmera.",
      "plate": "GHI7J89",
      "area": "Portaria",
      "classification": "confirmed"
    },
    {
      "id": "evt-013",
      "type": "person",
      "title": "Pessoa em área restrita",
      "cameraId": "cam-04",
      "time": "22:14",
      "date": "2026-11-29",
      "confidence": 81,
      "severity": "critical",
      "status": "resolved",
      "description": "Ocorrência fictícia dos dias anteriores, para a estatística de disparos da regra.",
      "area": "",
      "perimeterId": "per-01",
      "classification": "false_positive",
      "falseReason": "Animal"
    },
    {
      "id": "evt-014",
      "type": "person",
      "title": "Pessoa em área restrita",
      "cameraId": "cam-04",
      "time": "02:40",
      "date": "2026-11-28",
      "confidence": 81,
      "severity": "critical",
      "status": "resolved",
      "description": "Ocorrência fictícia dos dias anteriores, para a estatística de disparos da regra.",
      "area": "",
      "perimeterId": "per-01",
      "classification": "confirmed"
    },
    {
      "id": "evt-015",
      "type": "person",
      "title": "Pessoa em área restrita",
      "cameraId": "cam-09",
      "time": "19:05",
      "date": "2026-11-30",
      "confidence": 81,
      "severity": "critical",
      "status": "resolved",
      "description": "Ocorrência fictícia dos dias anteriores, para a estatística de disparos da regra.",
      "area": "",
      "perimeterId": "per-03",
      "classification": "confirmed",
      "dispatch": {
        "centralId": "ctr-01",
        "status": "received",
        "history": [
          {
            "at": "2026-11-30T22:05:10.000Z",
            "status": "waiting",
            "text": "Aguardando o operador confirmar."
          },
          {
            "at": "2026-11-30T22:06:02.000Z",
            "status": "sent",
            "text": "Confirmado pelo operador e enviado à central."
          },
          {
            "at": "2026-11-30T22:06:03.000Z",
            "status": "received",
            "text": "Recebido pela central (evento E130, zona 03)."
          }
        ]
      }
    },
    {
      "id": "evt-017",
      "type": "object",
      "title": "Câmera tampada",
      "cameraId": "cam-06",
      "time": "15:20",
      "date": "2026-12-01",
      "confidence": 92,
      "severity": "warning",
      "status": "new",
      "description": "A imagem ficou 92% escura de repente, fora do horário noturno. Pode ser sabotagem: confira a câmera no local. Ocorrência aberta pela verificação de saúde.",
      "area": "Garagem · Bloco B"
    },
    {
      "id": "evt-016",
      "type": "person",
      "title": "Pessoa em área restrita",
      "cameraId": "cam-09",
      "time": "11:52",
      "date": "2026-12-01",
      "confidence": 81,
      "severity": "critical",
      "status": "new",
      "description": "Ocorrência fictícia dos dias anteriores, para a estatística de disparos da regra.",
      "area": "",
      "perimeterId": "per-03",
      "dispatch": {
        "centralId": "ctr-01",
        "status": "waiting",
        "history": [
          {
            "at": "2026-12-01T14:52:00.000Z",
            "status": "waiting",
            "text": "Aguardando o operador confirmar."
          }
        ]
      }
    },
    ...seedWatchEvents
  ],
  "facialPeople": [
    {
      "id": "reference-01",
      "name": "Pessoa exemplo 01",
      "reference": "DEMO-01",
      "category": "Equipe fictícia",
      "notes": "Referência de exemplo para revisão de eventos."
    },
    {
      "id": "reference-02",
      "name": "Pessoa exemplo 02",
      "reference": "DEMO-02",
      "category": "Visitante fictício",
      "notes": "Cadastro demonstrativo com identificador interno."
    }
  ],
  "mosaics": [
    {
      "id": "mos-01",
      "name": "Visão geral · Operação",
      "layout": 4,
      "cameras": [
        "cam-01",
        "cam-02",
        "cam-03",
        "cam-04"
      ],
      "favorite": true
    },
    {
      "id": "mos-02",
      "name": "Residencial Aurora",
      "layout": 6,
      "cameras": [
        "cam-01",
        "cam-02",
        "cam-05",
        "cam-06",
        "cam-12"
      ],
      "favorite": false
    },
    {
      "id": "mos-03",
      "name": "Acessos e perímetros",
      "layout": 4,
      "cameras": [
        "cam-01",
        "cam-04",
        "cam-05",
        "cam-08"
      ],
      "favorite": false
    }
  ],
  "perimeters": [
    {
      "id": "per-01",
      "name": "Jardim lateral",
      "cameraId": "cam-04",
      "companyId": "emp-03",
      "mode": "alarm",
      "schedule": "Todos os dias · 20:00 → 06:00 (atravessa a meia-noite) + Sáb e dom · dia inteiro",
      "active": true,
      "type": "person",
      "kind": "detection",
      "priority": "critical",
      "shape": {
        "kind": "polygon",
        "points": [
          [
            0.48,
            0.32
          ],
          [
            0.66,
            0.3
          ],
          [
            0.74,
            0.92
          ],
          [
            0.44,
            0.94
          ]
        ]
      },
      "objects": [
        "person",
        "motorcycle",
        "bicycle"
      ],
      "trigger": "dwell",
      "dwellSeconds": 5,
      "sensitivity": 4,
      "minConfidence": 75,
      "windows": [
        {
          "days": [
            0,
            1,
            2,
            3,
            4,
            5,
            6
          ],
          "from": "20:00",
          "to": "06:00"
        },
        {
          "days": [
            0,
            6
          ],
          "from": "00:00",
          "to": "23:59"
        }
      ],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [],
        "userIds": [
          "usr-04"
        ],
        "channels": [
          "screen",
          "push",
          "whatsapp"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": true,
        "autoClip": false,
        "actionId": null,
        "central": null
      },
      "zone": {
        "left": 44,
        "top": 30,
        "width": 30,
        "height": 64
      }
    },
    {
      "id": "per-02",
      "name": "Entrada de veículos",
      "cameraId": "cam-01",
      "companyId": "emp-01",
      "mode": "record",
      "schedule": "Sempre",
      "active": true,
      "type": "vehicle",
      "kind": "detection",
      "priority": "info",
      "shape": {
        "kind": "line",
        "a": [
          0.18,
          0.62
        ],
        "b": [
          0.82,
          0.7
        ],
        "direction": "ab"
      },
      "objects": [
        "car",
        "motorcycle"
      ],
      "trigger": "cross",
      "dwellSeconds": 5,
      "sensitivity": 4,
      "minConfidence": 70,
      "windows": [{ "days": [0, 1, 2, 3, 4, 5, 6], "from": "20:00", "to": "06:00" }],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [
          "grp-01"
        ],
        "userIds": [],
        "channels": [
          "screen"
        ]
      },
      "responses": {
        "alert": false,
        "markRecording": true,
        "autoClip": false,
        "actionId": null,
        "central": null
      },
      "zone": null
    },
    {
      "id": "per-03",
      "name": "Área de carga",
      "cameraId": "cam-09",
      "companyId": "emp-02",
      "mode": "alarm",
      "schedule": "Seg a sex · 18:00 → 07:00 (atravessa a meia-noite) + Fora do horário comercial",
      "active": true,
      "type": "person",
      "kind": "detection",
      "priority": "critical",
      "shape": {
        "kind": "polygon",
        "points": [
          [
            0.1,
            0.4
          ],
          [
            0.55,
            0.38
          ],
          [
            0.6,
            0.95
          ],
          [
            0.08,
            0.95
          ]
        ]
      },
      "objects": [
        "person"
      ],
      "trigger": "enter",
      "dwellSeconds": 5,
      "sensitivity": 3,
      "minConfidence": 70,
      "windows": [
        {
          "days": [
            1,
            2,
            3,
            4,
            5
          ],
          "from": "18:00",
          "to": "07:00"
        }
      ],
      "outsideBusinessHours": true,
      "notify": {
        "groupIds": [
          "grp-03"
        ],
        "userIds": [],
        "channels": [
          "screen",
          "push",
          "central"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": true,
        "autoClip": true,
        "actionId": null,
        "central": {
          "zone": "03",
          "partition": "",
          "onlyAfterConfirm": true
        }
      },
      "zone": {
        "left": 8,
        "top": 38,
        "width": 52,
        "height": 57
      }
    },
    {
      "id": "per-04",
      "name": "Garagem Bloco A",
      "cameraId": "cam-02",
      "companyId": "emp-01",
      "mode": "alarm",
      "schedule": "Sempre",
      "active": false,
      "type": "object",
      "kind": "detection",
      "priority": "warning",
      "shape": {
        "kind": "polygon",
        "points": [
          [
            0.3,
            0.5
          ],
          [
            0.7,
            0.5
          ],
          [
            0.7,
            0.9
          ],
          [
            0.3,
            0.9
          ]
        ]
      },
      "objects": [
        "object",
        "suitcase",
        "backpack"
      ],
      "trigger": "dwell",
      "dwellSeconds": 120,
      "sensitivity": 3,
      "minConfidence": 70,
      "windows": [],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [
          "grp-01"
        ],
        "userIds": [],
        "channels": [
          "screen"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": true,
        "autoClip": false,
        "actionId": null,
        "central": null
      },
      "zone": {
        "left": 30,
        "top": 50,
        "width": 40,
        "height": 40
      }
    },
    {
      "id": "per-05",
      "name": "Contagem · Portaria",
      "cameraId": "cam-01",
      "companyId": "emp-01",
      "active": true,
      "kind": "detection",
      "priority": "info",
      "shape": {
        "kind": "line",
        "a": [
          0.35,
          0.55
        ],
        "b": [
          0.7,
          0.55
        ],
        "direction": "both"
      },
      "objects": [
        "person"
      ],
      "trigger": "count",
      "dwellSeconds": 5,
      "sensitivity": 3,
      "minConfidence": 70,
      "windows": [],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [],
        "userIds": [],
        "channels": []
      },
      "responses": {
        "alert": false,
        "markRecording": false,
        "autoClip": false,
        "actionId": null,
        "central": null
      },
      "mode": "record",
      "schedule": "Sempre",
      "type": "person",
      "zone": null
    },
    {
      "id": "per-07",
      "name": "Fundos · Perímetro externo",
      "cameraId": "cam-11",
      "companyId": "emp-03",
      "mode": "alarm",
      "schedule": "Sempre",
      "active": true,
      "type": "person",
      "kind": "detection",
      "priority": "critical",
      "shape": {
        "kind": "polygon",
        "points": [
          [
            0.12,
            0.45
          ],
          [
            0.88,
            0.42
          ],
          [
            0.9,
            0.95
          ],
          [
            0.1,
            0.95
          ]
        ]
      },
      "objects": [
        "person"
      ],
      "trigger": "enter",
      "dwellSeconds": 5,
      "sensitivity": 3,
      "minConfidence": 75,
      "windows": [],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [],
        "userIds": [],
        "channels": [
          "screen",
          "sound",
          "push"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": true,
        "autoClip": true,
        "actionId": null,
        "central": null
      },
      "zone": {
        "left": 12,
        "top": 44,
        "width": 76,
        "height": 51
      }
    },
    {
      "id": "per-08",
      "name": "Doca de serviço",
      "cameraId": "cam-09",
      "companyId": "emp-02",
      "mode": "alarm",
      "schedule": "Seg a sex, 08:00–18:00",
      "active": true,
      "type": "person",
      "kind": "detection",
      "priority": "critical",
      "shape": {
        "kind": "polygon",
        "points": [
          [
            0.12,
            0.45
          ],
          [
            0.88,
            0.42
          ],
          [
            0.9,
            0.95
          ],
          [
            0.1,
            0.95
          ]
        ]
      },
      "objects": [
        "person",
        "car",
        "truck"
      ],
      "trigger": "enter",
      "dwellSeconds": 5,
      "sensitivity": 3,
      "minConfidence": 75,
      "windows": [
        {
          "days": [
            1,
            2,
            3,
            4,
            5
          ],
          "from": "08:00",
          "to": "18:00"
        }
      ],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [],
        "userIds": [],
        "channels": [
          "screen",
          "sound",
          "push"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": true,
        "autoClip": true,
        "actionId": null,
        "central": null
      },
      "zone": {
        "left": 12,
        "top": 44,
        "width": 76,
        "height": 51
      }
    },
    {
      "id": "per-06",
      "name": "Pânico · Portaria",
      "cameraId": "",
      "companyId": "emp-01",
      "active": true,
      "kind": "panic",
      "priority": "critical",
      "shape": null,
      "objects": [],
      "trigger": "enter",
      "dwellSeconds": 5,
      "sensitivity": 3,
      "minConfidence": 70,
      "windows": [],
      "outsideBusinessHours": false,
      "notify": {
        "groupIds": [
          "grp-01"
        ],
        "userIds": [],
        "channels": [
          "screen",
          "push",
          "whatsapp",
          "central"
        ]
      },
      "responses": {
        "alert": true,
        "markRecording": false,
        "autoClip": false,
        "actionId": "act-01",
        "central": {
          "zone": "99",
          "partition": "",
          "onlyAfterConfirm": false
        }
      },
      "mode": "alarm",
      "schedule": "Sempre",
      "type": "object",
      "zone": null
    }
  ],
  "users": [
    {
      "id": "usr-01",
      "name": "Carlos Mendes",
      "email": "carlos@exemplo.test",
      "phone": "",
      "tier": "plataforma",
      "role": "admin",
      "companyId": null,
      "resellerId": null,
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Hoje, 15:40",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": "required",
        "mfaEnabled": true,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Todas as unidades",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-05",
      "name": "Sofia Ribeiro",
      "email": "sofia@exemplo.test",
      "phone": "+55 (62) 0000-0205",
      "tier": "gerente",
      "role": "admin",
      "companyId": "emp-02",
      "resellerId": null,
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Hoje, 11:05",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": true,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": true,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Centro Empresarial",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-06",
      "name": "Bruno Alves",
      "email": "bruno@exemplo.test",
      "phone": "",
      "tier": "coordenador",
      "role": "coordinator",
      "companyId": "emp-01",
      "resellerId": null,
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Hoje, 12:30",
      "notifications": {
        "email": true,
        "sms": true,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Residencial Aurora",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-02",
      "name": "Ana Martins",
      "email": "ana@exemplo.test",
      "phone": "",
      "tier": "operador",
      "role": "operator",
      "companyId": "emp-01",
      "resellerId": null,
      "unitId": "un-01",
      "coordinatorId": "usr-06",
      "managerId": null,
      "status": "active",
      "lastAccess": "Hoje, 14:52",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": [
        "live.view",
        "mosaics.manage",
        "map.view",
        "recordings.view",
        "search.description",
        "ptz.control",
        "events.view",
        "events.handle",
        "events.alerts",
        "plates.view",
        "objects.view",
        "cameras.view",
        "health.view",
        "reads.fix",
        "org.view"
      ],
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": [
          {
            "days": [
              1,
              2,
              3,
              4,
              5
            ],
            "from": "07:00",
            "to": "19:00"
          }
        ]
      },
      "unit": "Portaria",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-03",
      "name": "Pedro Lima",
      "email": "pedro@exemplo.test",
      "phone": "",
      "tier": "operador",
      "role": "operator",
      "companyId": "emp-02",
      "resellerId": null,
      "unitId": "un-04",
      "coordinatorId": null,
      "managerId": "usr-05",
      "status": "active",
      "lastAccess": "Hoje, 13:18",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [
          "198.51.100.24"
        ],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Torre 1",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-07",
      "name": "Paulo Nunes",
      "email": "paulo@exemplo.test",
      "phone": "",
      "tier": "revenda",
      "role": "admin",
      "companyId": null,
      "resellerId": "rev-01",
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Ontem, 18:20",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Todas as unidades",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-08",
      "name": "Helena Duarte",
      "email": "helena@exemplo.test",
      "phone": "",
      "tier": "residencial",
      "role": "resident",
      "companyId": "emp-03",
      "resellerId": null,
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Ontem, 09:12",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": true
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Parque das Oliveiras",
      "publicSecurity": false,
      "apartment": {
        "blockId": "blk-2",
        "number": "201"
      },
      "lockedUntil": null
    },
    {
      "id": "usr-04",
      "name": "Luiza Costa",
      "email": "luiza@exemplo.test",
      "phone": "",
      "tier": "operador",
      "role": "viewer",
      "companyId": "emp-03",
      "resellerId": null,
      "unitId": "un-07",
      "coordinatorId": null,
      "managerId": "usr-08",
      "status": "invited",
      "lastAccess": "Aguardando acesso",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": "2027-01-31",
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Áreas externas",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-09",
      "name": "Rafael Souza",
      "email": "rafael@exemplo.test",
      "phone": "+55 (62) 0000-0309",
      "tier": "revenda",
      "role": "technician",
      "companyId": null,
      "resellerId": "rev-03",
      "unitId": null,
      "coordinatorId": null,
      "managerId": null,
      "status": "active",
      "lastAccess": "Ontem, 17:40",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Todas as unidades",
      "publicSecurity": false,
      "apartment": null,
      "lockedUntil": null
    },
    {
      "id": "usr-10",
      "name": "Marcos Teixeira",
      "email": "marcos@exemplo.test",
      "phone": "+55 (62) 0000-0310",
      "tier": "operador",
      "role": "operator",
      "companyId": "emp-02",
      "resellerId": null,
      "unitId": null,
      "coordinatorId": null,
      "managerId": "usr-05",
      "status": "active",
      "lastAccess": "Hoje, 08:12",
      "notifications": {
        "email": true,
        "sms": false,
        "whatsapp": false,
        "telegram": false
      },
      "permissions": null,
      "access": {
        "mfa": null,
        "mfaEnabled": false,
        "maxSessions": null,
        "lockAfter": null,
        "idleMinutes": null,
        "ipAllow": [
          "198.51.100.24"
        ],
        "validUntil": null,
        "appAccess": true,
        "logPages": false,
        "schedule": []
      },
      "unit": "Todas as unidades",
      "publicSecurity": true,
      "apartment": null,
      "lockedUntil": null
    }
  ],
  "sessions": [
    {
      "id": "ses-01",
      "userId": "usr-01",
      "kind": "web",
      "ip": "203.0.113.10",
      "device": "Chrome · Windows",
      "startedAt": "2026-12-01 08:02",
      "lastActivity": "2026-12-01 15:40"
    },
    {
      "id": "ses-02",
      "userId": "usr-01",
      "kind": "app",
      "ip": "203.0.113.11",
      "device": "App NUVMI · Android",
      "startedAt": "2026-11-29 19:15",
      "lastActivity": "2026-12-01 13:04"
    },
    {
      "id": "ses-03",
      "userId": "usr-02",
      "kind": "web",
      "ip": "198.51.100.7",
      "device": "Edge · Windows",
      "startedAt": "2026-12-01 07:01",
      "lastActivity": "2026-12-01 14:52"
    },
    {
      "id": "ses-04",
      "userId": "usr-05",
      "kind": "web",
      "ip": "198.51.100.30",
      "device": "Safari · macOS",
      "startedAt": "2026-12-01 09:10",
      "lastActivity": "2026-12-01 11:05"
    },
    {
      "id": "ses-05",
      "userId": "usr-05",
      "kind": "app",
      "ip": "198.51.100.31",
      "device": "App NUVMI · iOS",
      "startedAt": "2026-11-30 21:40",
      "lastActivity": "2026-12-01 10:22"
    }
  ],
  "companies": [
    {
      "id": "emp-01",
      "name": "Residencial Aurora",
      "legalName": "Residencial Aurora (exemplo)",
      "type": "condominio",
      "document": "00.000.000/0001-00",
      "contact": "Responsável · Exemplo",
      "email": "aurora@exemplo.test",
      "phone": "+55 (62) 0000-0301",
      "city": "Goiânia · GO",
      "address": "Rua Exemplo, 100",
      "resellerId": "rev-01",
      "integratorId": "rev-03",
      "planId": "pl-02",
      "status": "active",
      "since": "2025-05-02",
      "units": [
        {
          "id": "un-01",
          "name": "Portaria"
        },
        {
          "id": "un-02",
          "name": "Garagem"
        },
        {
          "id": "un-03",
          "name": "Áreas comuns"
        }
      ],
      "security": {
        "mfa": "optional",
        "maxSessions": 3,
        "lockAfter": 5,
        "idleMinutes": 30
      },
      "brand": null,
      "housing": {
        "config": {
          "naming": "letters",
          "start": "A",
          "end": "B",
          "prefixBlock": true,
          "floors": 4,
          "perFloor": 4
        },
        "blocks": [
          {
            "id": "blk-a",
            "name": "Bloco A",
            "apartments": [
              "A-101",
              "A-102",
              "A-103",
              "A-104",
              "A-201",
              "A-202",
              "A-203",
              "A-204",
              "A-301",
              "A-302",
              "A-303",
              "A-304",
              "A-401",
              "A-402",
              "A-403",
              "A-404"
            ]
          },
          {
            "id": "blk-b",
            "name": "Bloco B",
            "apartments": [
              "B-101",
              "B-102",
              "B-103",
              "B-104",
              "B-201",
              "B-202",
              "B-203",
              "B-204",
              "B-301",
              "B-302",
              "B-303",
              "B-304",
              "B-401",
              "B-402",
              "B-403",
              "B-404"
            ]
          }
        ]
      },
      "businessHours": [],
      "accessCode": "AURORA-2026",
      "supervision": null,
      "healthLimits": null,
      "healthReport": { "monthly": true, "emails": ["sindico@aurora.exemplo.test"] },
      "reportEmails": ["sindico@aurora.exemplo.test"],
      "monitoring": {
        "centralId": "ctr-01",
        "account": "0388",
        "partition": "01"
      }
    },
    {
      "id": "emp-02",
      "name": "Centro Empresarial",
      "legalName": "Centro Empresarial (exemplo)",
      "type": "empresa",
      "document": "00.000.000/0002-00",
      "contact": "Daniel · Exemplo",
      "email": "centro@exemplo.test",
      "phone": "+55 (62) 0000-0302",
      "city": "Goiânia · GO",
      "address": "Avenida Exemplo, 2000",
      "resellerId": "rev-01",
      "integratorId": "rev-01",
      "planId": "pl-03",
      "status": "active",
      "since": "2025-06-18",
      "units": [
        {
          "id": "un-04",
          "name": "Torre 1"
        },
        {
          "id": "un-05",
          "name": "Torre 2"
        },
        {
          "id": "un-06",
          "name": "Estacionamento"
        }
      ],
      "security": {
        "mfa": "required",
        "maxSessions": 2,
        "lockAfter": 5,
        "idleMinutes": 15
      },
      "brand": {
        "logo": "",
        "color": "#14201F",
        "watermark": "Centro Empresarial · {nome} · {data}",
        "terms": "own",
        "termsText": "Termo de uso de exemplo da empresa."
      },
      "housing": null,
      "businessHours": [
        {
          "days": [
            1,
            2,
            3,
            4,
            5
          ],
          "from": "08:00",
          "to": "18:00"
        }
      ],
      "accessCode": "CENTRO-2026",
      "supervision": null,
      "healthLimits": null,
      "healthReport": { "monthly": false, "emails": [] },
      "monitoring": {
        "centralId": "ctr-01",
        "account": "0412",
        "partition": "01"
      }
    },
    {
      "id": "emp-03",
      "name": "Parque das Oliveiras",
      "legalName": "Parque das Oliveiras (exemplo)",
      "type": "condominio",
      "document": "00.000.000/0003-00",
      "contact": "Rafaela · Exemplo",
      "email": "parque@exemplo.test",
      "phone": "+55 (62) 0000-0303",
      "city": "Aparecida de Goiânia · GO",
      "address": "Alameda Exemplo, 45",
      "resellerId": "rev-02",
      "integratorId": "rev-04",
      "planId": "pl-04",
      "status": "trial",
      "since": "2026-11-20",
      "units": [
        {
          "id": "un-07",
          "name": "Áreas externas"
        },
        {
          "id": "un-08",
          "name": "Perímetro"
        }
      ],
      "security": {
        "mfa": "optional",
        "maxSessions": 3,
        "lockAfter": 5,
        "idleMinutes": 30
      },
      "brand": null,
      "housing": {
        "config": {
          "naming": "numbers",
          "start": "1",
          "end": "3",
          "prefixBlock": false,
          "floors": 3,
          "perFloor": 2
        },
        "blocks": [
          {
            "id": "blk-1",
            "name": "Bloco 1",
            "apartments": [
              "101",
              "102",
              "201",
              "202",
              "301",
              "302"
            ]
          },
          {
            "id": "blk-2",
            "name": "Bloco 2",
            "apartments": [
              "101",
              "102",
              "201",
              "202",
              "301",
              "302"
            ]
          },
          {
            "id": "blk-3",
            "name": "Bloco 3",
            "apartments": [
              "101",
              "102",
              "201",
              "202",
              "301",
              "302"
            ]
          }
        ]
      },
      "businessHours": [],
      "accessCode": "OLIVEIRAS-2026",
      "supervision": null,
      "healthLimits": null,
      "healthReport": { "monthly": false, "emails": [] },
      "monitoring": null
    }
  ],
  "resellers": [
    {
      "id": "rev-01",
      "kind": "revenda-integrador",
      "name": "Parceiro Centro-Oeste",
      "legalName": "Parceiro Centro-Oeste Tecnologia Ltda. (exemplo)",
      "document": "00.000.000/0101-00",
      "contact": "Contato demonstração",
      "email": "parceiro@exemplo.test",
      "phone": "+55 (62) 0000-0101",
      "city": "Goiânia · GO",
      "status": "active",
      "since": "2025-03-10",
      "brand": {
        "logo": "",
        "color": "#00776B",
        "watermark": "{nome} · {data}",
        "terms": "both",
        "termsText": "Termo de uso de exemplo da revenda."
      },
      "limits": {
        "cameras": 120,
        "storageTb": 20
      },
      "domain": "monitoramento.parceiro-centro-oeste.test",
      "apps": {
        "ios": "https://apps.exemplo.test/ios/centro-oeste",
        "android": "https://apps.exemplo.test/android/centro-oeste"
      },
      "channels": {
        "sms": {
          "enabled": true,
          "sender": "Parceiro CO",
          "keyConfigured": true
        },
        "whatsapp": {
          "enabled": true,
          "sender": "+55 (62) 0000-0190",
          "keyConfigured": true
        },
        "telegram": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        }
      },
      "problemAlertMinutes": 30,
      "webhooks": [
        {
          "id": "wh-01",
          "name": "Central de monitoramento",
          "url": "https://central.exemplo.test/nuvmi",
          "events": [
            "event.created",
            "camera.offline"
          ],
          "active": true
        }
      ],
      "apiTokenHint": "a3f9",
      "publicAgreements": [
        "cortex",
        "detecta"
      ]
    },
    {
      "id": "rev-02",
      "kind": "revenda",
      "name": "Parceiro Sudeste",
      "legalName": "Parceiro Sudeste Segurança Ltda. (exemplo)",
      "document": "00.000.000/0102-00",
      "contact": "Contato demonstração",
      "email": "sudeste@exemplo.test",
      "phone": "+55 (11) 0000-0102",
      "city": "São Paulo · SP",
      "status": "active",
      "since": "2025-08-22",
      "brand": {
        "logo": "",
        "color": "#168BCB",
        "watermark": "{id} · {data}",
        "terms": "system",
        "termsText": ""
      },
      "limits": {
        "cameras": 60,
        "storageTb": 10
      },
      "domain": "",
      "apps": {
        "ios": "",
        "android": ""
      },
      "channels": {
        "sms": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "whatsapp": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "telegram": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        }
      },
      "problemAlertMinutes": 60,
      "webhooks": [],
      "apiTokenHint": "",
      "publicAgreements": []
    },
    {
      "id": "rev-03",
      "kind": "integrador",
      "name": "Integradora Horizonte",
      "legalName": "Integradora Horizonte Instalações Ltda. (exemplo)",
      "document": "00.000.000/0103-00",
      "contact": "Contato demonstração",
      "email": "horizonte@exemplo.test",
      "phone": "+55 (62) 0000-0103",
      "city": "Goiânia · GO",
      "status": "active",
      "since": "2025-05-14",
      "brand": {
        "logo": "",
        "color": "#98651D",
        "watermark": "{nome} · {data}",
        "terms": "system",
        "termsText": ""
      },
      "limits": {
        "cameras": 0,
        "storageTb": 0
      },
      "domain": "",
      "apps": {
        "ios": "",
        "android": ""
      },
      "channels": {
        "sms": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "whatsapp": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "telegram": {
          "enabled": true,
          "sender": "@horizonte_alertas_bot",
          "keyConfigured": true
        }
      },
      "problemAlertMinutes": 120,
      "webhooks": [],
      "apiTokenHint": "",
      "publicAgreements": []
    },
    {
      "id": "rev-04",
      "kind": "integrador",
      "name": "Integradora Litoral",
      "legalName": "Integradora Litoral Instalações Ltda. (exemplo)",
      "document": "00.000.000/0104-00",
      "contact": "Contato demonstração",
      "email": "litoral@exemplo.test",
      "phone": "+55 (13) 0000-0104",
      "city": "Santos · SP",
      "status": "active",
      "since": "2026-01-20",
      "brand": {
        "logo": "",
        "color": "#5B6BB5",
        "watermark": "{nome} · {data}",
        "terms": "system",
        "termsText": ""
      },
      "limits": {
        "cameras": 0,
        "storageTb": 0
      },
      "domain": "",
      "apps": {
        "ios": "",
        "android": ""
      },
      "channels": {
        "sms": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "whatsapp": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        },
        "telegram": {
          "enabled": false,
          "sender": "",
          "keyConfigured": false
        }
      },
      "problemAlertMinutes": 120,
      "webhooks": [],
      "apiTokenHint": "",
      "publicAgreements": []
    }
  ],
  "plans": [
    {
      "id": "pl-01",
      "resellerId": "rev-01",
      "name": "Essencial",
      "description": "Monitoramento e gravação com regras de perímetro.",
      "monthlyPrice": 199.9,
      "maxCameras": 8,
      "maxUsers": 10,
      "retentionDays": 15,
      "analytics": [
        "perimeter"
      ],
      "active": true,
      "clips": {
        "maxHours": 2,
        "maxDays": 7
      },
      "auditDays": 90
    },
    {
      "id": "pl-02",
      "resellerId": "rev-01",
      "name": "Profissional",
      "description": "Analíticos de pessoas, placas e objetos.",
      "monthlyPrice": 449.9,
      "maxCameras": 20,
      "maxUsers": 30,
      "retentionDays": 30,
      "analytics": [
        "perimeter",
        "facial",
        "plates",
        "objects"
      ],
      "active": true,
      "clips": {
        "maxHours": 12,
        "maxDays": 90
      },
      "auditDays": 365
    },
    {
      "id": "pl-03",
      "resellerId": "rev-01",
      "name": "Completo",
      "description": "Todos os analíticos e o atendente IA.",
      "monthlyPrice": 899.9,
      "maxCameras": 60,
      "maxUsers": 100,
      "retentionDays": 60,
      "analytics": [
        "perimeter",
        "facial",
        "plates",
        "objects",
        "loss",
        "phone"
      ],
      "active": true,
      "clips": {
        "maxHours": 12,
        "maxDays": null
      },
      "auditDays": 365
    },
    {
      "id": "pl-04",
      "resellerId": "rev-02",
      "name": "Condomínio",
      "description": "Pensado para portarias e áreas comuns.",
      "monthlyPrice": 249.9,
      "maxCameras": 12,
      "maxUsers": 50,
      "retentionDays": 30,
      "analytics": [
        "perimeter",
        "plates"
      ],
      "active": true,
      "clips": {
        "maxHours": 2,
        "maxDays": 30
      },
      "auditDays": 365
    },
    {
      "id": "pl-05",
      "resellerId": null,
      "name": "Corporativo NUVMI",
      "description": "Plano direto da NUVMI para grandes operações.",
      "monthlyPrice": 1490,
      "maxCameras": 150,
      "maxUsers": 300,
      "retentionDays": 90,
      "analytics": [
        "perimeter",
        "facial",
        "plates",
        "objects",
        "loss",
        "phone"
      ],
      "active": true,
      "clips": {
        "maxHours": 12,
        "maxDays": null
      },
      "auditDays": 1825
    }
  ],
  "groups": [
    {
      "id": "grp-01",
      "companyId": "emp-01",
      "name": "Portaria e garagem",
      "description": "Equipe que acompanha os acessos de pessoas e veículos.",
      "visibility": "private",
      "alerts": true,
      "coordinatorId": "usr-06",
      "userIds": [
        "usr-06",
        "usr-02"
      ],
      "cameraIds": [
        "cam-13",
        "cam-01",
        "cam-02",
        "cam-05",
        "cam-06"
      ]
    },
    {
      "id": "grp-02",
      "companyId": "emp-01",
      "name": "Áreas comuns",
      "description": "Câmeras que todos os usuários do condomínio podem ver.",
      "visibility": "public",
      "alerts": false,
      "coordinatorId": "usr-06",
      "userIds": [],
      "cameraIds": [
        "cam-12"
      ]
    },
    {
      "id": "grp-03",
      "companyId": "emp-02",
      "name": "Recepção e torres",
      "description": "Recepção e acessos das torres comerciais.",
      "visibility": "private",
      "alerts": true,
      "coordinatorId": null,
      "userIds": [
        "usr-05",
        "usr-03"
      ],
      "cameraIds": [
        "cam-03",
        "cam-09"
      ]
    }
  ],
  "opportunities": [
    {
      "id": "opo-01",
      "partnerId": "rev-01",
      "document": "00.000.000/0201-00",
      "name": "Condomínio Exemplo Norte",
      "city": "Goiânia · GO",
      "cameras": 24,
      "analytics": [
        "perimeter",
        "plates"
      ],
      "notes": "Portaria remota e leitura de placas nas duas entradas. Contrato de 24 meses.",
      "status": "pending",
      "createdAt": "2026-11-28",
      "validUntil": null
    },
    {
      "id": "opo-02",
      "partnerId": "rev-02",
      "document": "00.000.000/0202-00",
      "name": "Rede de Lojas Exemplo",
      "city": "Campinas · SP",
      "cameras": 60,
      "analytics": [
        "objects",
        "loss"
      ],
      "notes": "Prevenção de perdas em 6 lojas.",
      "status": "approved",
      "createdAt": "2026-10-02",
      "validUntil": "2027-01-31"
    },
    {
      "id": "opo-03",
      "partnerId": "rev-01",
      "document": "00.000.000/0203-00",
      "name": "Centro Empresarial",
      "city": "Goiânia · GO",
      "cameras": 12,
      "analytics": [
        "perimeter",
        "facial"
      ],
      "notes": "Virou cliente em 2026.",
      "status": "won",
      "createdAt": "2025-12-10",
      "validUntil": "2026-03-10"
    },
    {
      "id": "opo-04",
      "partnerId": "rev-02",
      "document": "00.000.000/0201-00",
      "name": "Condomínio Exemplo Norte",
      "city": "Goiânia · GO",
      "cameras": 20,
      "analytics": [
        "perimeter"
      ],
      "notes": "Mesmo cliente registrado por outro parceiro.",
      "status": "rejected",
      "createdAt": "2026-11-30",
      "validUntil": null,
      "decisionNote": "Já existe uma reserva pendente de outro parceiro para este CNPJ."
    }
  ],
  "invoices": [
    {
      "id": "fat-01",
      "partnerId": "rev-01",
      "month": "2026-06",
      "amount": 498.6,
      "cameras": 8,
      "status": "paid",
      "dueDate": "2026-07-10"
    },
    {
      "id": "fat-02",
      "partnerId": "rev-01",
      "month": "2026-07",
      "amount": 512.4,
      "cameras": 8,
      "status": "paid",
      "dueDate": "2026-08-10"
    },
    {
      "id": "fat-03",
      "partnerId": "rev-01",
      "month": "2026-08",
      "amount": 512.4,
      "cameras": 8,
      "status": "paid",
      "dueDate": "2026-09-10"
    },
    {
      "id": "fat-04",
      "partnerId": "rev-01",
      "month": "2026-09",
      "amount": 561.2,
      "cameras": 9,
      "status": "paid",
      "dueDate": "2026-10-10"
    },
    {
      "id": "fat-05",
      "partnerId": "rev-01",
      "month": "2026-10",
      "amount": 578.8,
      "cameras": 9,
      "status": "paid",
      "dueDate": "2026-11-10"
    },
    {
      "id": "fat-06",
      "partnerId": "rev-01",
      "month": "2026-11",
      "amount": 578.8,
      "cameras": 9,
      "status": "open",
      "dueDate": "2026-12-10"
    },
    {
      "id": "fat-07",
      "partnerId": "rev-02",
      "month": "2026-06",
      "amount": 88.4,
      "cameras": 3,
      "status": "paid",
      "dueDate": "2026-07-10"
    },
    {
      "id": "fat-08",
      "partnerId": "rev-02",
      "month": "2026-07",
      "amount": 88.4,
      "cameras": 3,
      "status": "paid",
      "dueDate": "2026-08-10"
    },
    {
      "id": "fat-09",
      "partnerId": "rev-02",
      "month": "2026-08",
      "amount": 92.1,
      "cameras": 3,
      "status": "paid",
      "dueDate": "2026-09-10"
    },
    {
      "id": "fat-10",
      "partnerId": "rev-02",
      "month": "2026-09",
      "amount": 92.1,
      "cameras": 3,
      "status": "paid",
      "dueDate": "2026-10-10"
    },
    {
      "id": "fat-11",
      "partnerId": "rev-02",
      "month": "2026-10",
      "amount": 101.9,
      "cameras": 3,
      "status": "overdue",
      "dueDate": "2026-11-10"
    },
    {
      "id": "fat-12",
      "partnerId": "rev-02",
      "month": "2026-11",
      "amount": 101.9,
      "cameras": 3,
      "status": "open",
      "dueDate": "2026-12-10"
    }
  ],
  "calls": [
    {
      "id": "call-01",
      "contact": "Visitante · Exemplo",
      "number": "+55 (62) 0000-0001",
      "time": "Hoje, 15:28",
      "duration": "02:14",
      "status": "completed",
      "summary": "Exemplo: atendimento da portaria e orientação sobre acesso de visitante. Transcrição fictícia."
    },
    {
      "id": "call-02",
      "contact": "Portaria · Exemplo",
      "number": "+55 (62) 0000-0002",
      "time": "Hoje, 14:56",
      "duration": "01:08",
      "status": "completed",
      "summary": "Exemplo: consulta sobre procedimento de entrada. Nenhuma chamada real foi realizada."
    },
    {
      "id": "call-03",
      "contact": "Chamada de teste",
      "number": "+55 (62) 0000-0003",
      "time": "Hoje, 13:40",
      "duration": "00:00",
      "status": "missed",
      "summary": "Registro fictício de chamada não atendida."
    }
  ],
  "models": [
    {
      "id": "mod-01",
      "name": "Detecção de pessoas e objetos",
      "type": "Objetos",
      "version": "2.4.0",
      "status": "active",
      "accuracy": 96.2,
      "updated": "01/12/2026"
    },
    {
      "id": "mod-02",
      "name": "Leitura de placas brasileiras",
      "type": "OCR/LPR",
      "version": "1.8.2",
      "status": "active",
      "accuracy": 98.4,
      "updated": "30/11/2026"
    },
    {
      "id": "mod-03",
      "name": "Análise facial",
      "type": "Facial",
      "version": "1.3.0",
      "status": "testing",
      "accuracy": 94.8,
      "updated": "29/11/2026"
    }
  ],
  "audit": seedAudit,
  "securityAlerts": seedSecurityAlerts,
  "accessRequests": seedAccessRequests,
  "cameraProblems": seedProblems,
  "maintenances": seedMaintenances,
  "tickets": seedTickets,
  "healthNotices": seedNotices,
  "videoServers": seedServers,
  "registeredVehicles": [],
  "plateCorrections": [],
  "reportSchedules": seedReportSchedules,
  "points": [],
  "regions": [],
  "companyWebhooks": seedWebhooks,
  "hookDeliveries": seedHookDeliveries,
  "apiKeys": seedApiKeys,
  "integrationNotices": seedIntegrationNotices,
  "searches": seedSearches,
  "faceSearches": [],
  "searchFeedback": [],
  "watchEntries": seedWatchEntries,
  "watchHits": seedWatchHits,
  "plateClones": seedPlateClones,
  "plateReads": seedPlateReads,
  "centrals": [
    {
      "id": "ctr-01",
      "partnerId": "rev-01",
      "kind": "sigmaweb",
      "name": "Central Centro-Oeste",
      "host": "central.exemplo.test",
      "port": 443,
      "username": "integracao",
      "tokenSet": true,
      "active": true
    },
    {
      "id": "ctr-02",
      "partnerId": "rev-02",
      "kind": "contactid",
      "name": "Central Sudeste (Contact ID)",
      "host": "192.0.2.50",
      "port": 9100,
      "username": "",
      "tokenSet": false,
      "active": false
    }
  ],
  "clips": [
    {
      "id": "crt-01",
      "protocol": "CRT-2026-000141",
      "companyId": "emp-01",
      "cameraIds": [
        "cam-01",
        "cam-05"
      ],
      "name": "Entrada de veículo suspeito",
      "start": "2026-12-01T13:20:40-03:00",
      "end": "2026-12-01T13:24:10-03:00",
      "speed": "normal",
      "eventId": "evt-012",
      "options": {
        "timestamp": true,
        "watermark": true
      },
      "status": "ready",
      "progress": 100,
      "failReason": null,
      "gaps": 0,
      "files": [
        {
          "cameraId": "cam-01",
          "bytes": 52500000,
          "sha256": "e60c2c52462977f3f847265f470180bd505d57ab1ff0ec275c43a37c5479bba2"
        },
        {
          "cameraId": "cam-05",
          "bytes": 49800000,
          "sha256": "e60c2c52462977f3f847265f470180bd505d57ab1ff0ec275c43a37c5479bba2"
        }
      ],
      "validUntil": "2026-12-31",
      "createdBy": "usr-06",
      "createdByName": "Bruno Alves",
      "createdAt": "2026-12-01T16:31:00.000Z",
      "links": [
        {
          "id": "lnk-01",
          "createdAt": "2026-12-01T16:40:00.000Z",
          "expiresAt": "2026-12-08T16:40:00.000Z",
          "hasPassword": true,
          "opens": 2,
          "revoked": false
        }
      ],
      "accessLog": [
        {
          "at": "2026-12-01T16:35:12.000Z",
          "who": "Bruno Alves",
          "ip": "203.0.113.24",
          "kind": "download"
        },
        {
          "at": "2026-12-01T16:40:00.000Z",
          "who": "Bruno Alves",
          "ip": "203.0.113.24",
          "kind": "link-created"
        },
        {
          "at": "2026-12-01T17:02:41.000Z",
          "who": "Link de compartilhamento",
          "ip": "198.51.100.17",
          "kind": "link-open"
        },
        {
          "at": "2026-12-01T17:03:05.000Z",
          "who": "Link de compartilhamento",
          "ip": "198.51.100.17",
          "kind": "download"
        }
      ]
    },
    {
      "id": "crt-02",
      "protocol": "CRT-2026-000142",
      "companyId": "emp-01",
      "cameraIds": [
        "cam-02"
      ],
      "name": "Movimentação garagem",
      "start": "2026-12-01T14:02:00-03:00",
      "end": "2026-12-01T14:20:00-03:00",
      "speed": "2x",
      "eventId": "evt-010",
      "options": {
        "timestamp": true,
        "watermark": true
      },
      "status": "processing",
      "progress": 62,
      "failReason": null,
      "gaps": 1,
      "files": [],
      "validUntil": "2026-12-08",
      "createdBy": "usr-02",
      "createdByName": "Ana Martins",
      "createdAt": "2026-12-01T18:40:00.000Z",
      "links": [],
      "accessLog": []
    },
    {
      "id": "crt-03",
      "protocol": "CRT-2026-000140",
      "companyId": "emp-01",
      "cameraIds": [
        "cam-12"
      ],
      "name": "Hall · conferência de entrega",
      "start": "2026-11-30T10:00:00-03:00",
      "end": "2026-11-30T10:12:00-03:00",
      "speed": "normal",
      "eventId": null,
      "options": {
        "timestamp": true,
        "watermark": false
      },
      "status": "failed",
      "progress": 0,
      "failReason": "A câmera estava sem gravação neste horário.",
      "gaps": 1,
      "files": [],
      "validUntil": "2026-12-07",
      "createdBy": "usr-06",
      "createdByName": "Bruno Alves",
      "createdAt": "2026-11-30T15:20:00.000Z",
      "links": [],
      "accessLog": []
    },
    {
      "id": "crt-04",
      "protocol": "CRT-2026-000131",
      "companyId": "emp-01",
      "cameraIds": [
        "cam-05"
      ],
      "name": "Saída · 20/11",
      "start": "2026-11-20T08:10:00-03:00",
      "end": "2026-11-20T08:15:00-03:00",
      "speed": "normal",
      "eventId": null,
      "options": {
        "timestamp": true,
        "watermark": true
      },
      "status": "ready",
      "progress": 100,
      "failReason": null,
      "gaps": 0,
      "files": [
        {
          "cameraId": "cam-05",
          "bytes": 37400000,
          "sha256": "e60c2c52462977f3f847265f470180bd505d57ab14f0dad6b6285aad9586fbbc"
        }
      ],
      "validUntil": "2026-11-27",
      "createdBy": "usr-02",
      "createdByName": "Ana Martins",
      "createdAt": "2026-11-20T11:30:00.000Z",
      "links": [],
      "accessLog": [
        {
          "at": "2026-11-20T11:41:00.000Z",
          "who": "Ana Martins",
          "ip": "203.0.113.31",
          "kind": "download"
        }
      ]
    },
    {
      "id": "crt-05",
      "protocol": "CRT-2026-000057",
      "companyId": "emp-02",
      "cameraIds": [
        "cam-03"
      ],
      "name": "Recepção · visitante sem crachá",
      "start": "2026-12-01T14:46:00-03:00",
      "end": "2026-12-01T14:50:30-03:00",
      "speed": "normal",
      "eventId": "evt-008",
      "options": {
        "timestamp": true,
        "watermark": true
      },
      "status": "ready",
      "progress": 100,
      "failReason": null,
      "gaps": 0,
      "files": [
        {
          "cameraId": "cam-03",
          "bytes": 67100000,
          "sha256": "e60c2c52462977f3f847265f470180bd505d57ab13f0d9438e25dd1e2c9b8925"
        }
      ],
      "validUntil": null,
      "createdBy": "usr-05",
      "createdByName": "Sofia Ribeiro",
      "createdAt": "2026-12-01T18:02:00.000Z",
      "links": [],
      "accessLog": []
    }
  ],
  "timelapses": [
    {
      "id": "tlp-01",
      "protocol": "TLP-2026-000011",
      "companyId": "emp-01",
      "cameraId": "cam-12",
      "name": "Reforma do hall · semana 47",
      "origin": "recorded",
      "start": "2026-11-23T07:00:00-03:00",
      "end": "2026-11-28T18:00:00-03:00",
      "dailyWindow": {
        "from": "07:00",
        "to": "18:00",
        "days": [
          1,
          2,
          3,
          4,
          5,
          6
        ]
      },
      "durationSeconds": 60,
      "fps": 30,
      "intervalSeconds": 132,
      "photos": 1800,
      "appearance": {
        "logo": "top-left",
        "timestamp": "bottom-right",
        "effect": "deflicker"
      },
      "status": "ready",
      "progress": 100,
      "failReason": null,
      "file": {
        "bytes": 88000000,
        "sha256": "f10c3da344454b4ab1156928dcb470c86c0ddcb49bd220a627c9ba54c9900b65"
      },
      "validUntil": "2026-12-29",
      "createdBy": "usr-06",
      "createdByName": "Bruno Alves",
      "createdAt": "2026-11-29T12:00:00.000Z",
      "links": [],
      "accessLog": []
    },
    {
      "id": "tlp-02",
      "protocol": "TLP-2026-000012",
      "companyId": "emp-01",
      "cameraId": "cam-06",
      "name": "Fluxo da garagem · sábado",
      "origin": "recorded",
      "start": "2026-11-28T06:00:00-03:00",
      "end": "2026-11-28T22:00:00-03:00",
      "dailyWindow": null,
      "durationSeconds": 30,
      "fps": 30,
      "intervalSeconds": 64,
      "photos": 900,
      "appearance": {
        "logo": null,
        "timestamp": "bottom-right",
        "effect": "none"
      },
      "status": "generating",
      "progress": 40,
      "failReason": null,
      "file": null,
      "validUntil": "2026-12-08",
      "createdBy": "usr-06",
      "createdByName": "Bruno Alves",
      "createdAt": "2026-12-01T18:20:00.000Z",
      "links": [],
      "accessLog": []
    },
    {
      "id": "tlp-03",
      "protocol": "TLP-2026-000013",
      "companyId": "emp-01",
      "cameraId": "cam-02",
      "name": "Pintura da garagem",
      "origin": "scheduled",
      "start": "2026-12-05T08:00:00-03:00",
      "end": "2026-12-19T17:00:00-03:00",
      "dailyWindow": {
        "from": "08:00",
        "to": "17:00",
        "days": [
          1,
          2,
          3,
          4,
          5
        ]
      },
      "durationSeconds": 60,
      "fps": 30,
      "intervalSeconds": 162,
      "photos": 1800,
      "appearance": {
        "logo": "top-left",
        "timestamp": "bottom-right",
        "effect": "deflicker"
      },
      "status": "scheduled",
      "progress": 0,
      "failReason": null,
      "file": null,
      "validUntil": "2027-01-19",
      "createdBy": "usr-06",
      "createdByName": "Bruno Alves",
      "createdAt": "2026-12-01T17:00:00.000Z",
      "links": [],
      "accessLog": []
    }
  ],
  "alertPrefs": [],
  "alertPolicies": [
    {
      "id": "emp-01",
      "roles": {
        "operator": {
          "lockCritical": true,
          "matrix": {
            "critical": {
              "screen": true,
              "sound": true,
              "push": true
            },
            "warning": {
              "screen": true,
              "sound": true
            },
            "watchlist": {
              "screen": true
            },
            "group": {
              "screen": true
            },
            "health": {},
            "files": {
              "screen": true
            },
            "security": { "screen": true, "email": true },
            "requests": { "screen": true }
          }
        }
      }
    }
  ]
};

// Passo 9: pontos e regiões saem dos textos livres das câmeras (mesma regra da passagem dos dados salvos).
{
  const org = seedOrganization(seedCollections.cameras, seedCollections.companies);
  seedCollections.cameras = org.cameras;
  seedCollections.points = org.points;
  seedCollections.regions = org.regions;
}

export const seedSettings: Settings = {
  "notifications": true,
  "email": "operacao@exemplo.test",
  "smtpHost": "",
  "smtpPort": "587",
  "retention": 30,
  "twoFactor": false,
  "phoneAgent": "Aurora",
  "phoneEnabled": false,
  "phoneGreeting": "",
  "storageThreshold": 80
};

export const seedProfile: Profile = {
  "name": "Carlos Mendes",
  "email": "carlos@exemplo.test",
  "company": "LAB21",
  "phone": ""
};

