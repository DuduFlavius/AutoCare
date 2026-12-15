import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {latestTraccarPositions} from '../src/lib/fleet-live/traccar';
import {incidentReport} from '../src/lib/incident-report';
import {decryptIncident,encryptIncident,type Incident} from '../src/lib/signature27-vault';

test('Fleet Live adapter respects scoped assignments and keeps only the latest valid, fresh fix',()=>{
  const fix={deviceId:7,valid:true,latitude:46.5,longitude:24.5,fixTime:'2025-06-08T11:58:00Z'};
  const now=new Date('2025-06-08T12:00:00Z');
  const results=latestTraccarPositions([
    {...fix,deviceId:8},{...fix,deviceId:9},{...fix,latitude:190},{...fix,valid:false},
    fix,{...fix,latitude:47,fixTime:'2025-06-08T13:59:00+02:00'},
    {...fix,latitude:48,fixTime:'2025-06-08T12:01:00Z'},
    {...fix,latitude:45,fixTime:'2025-06-08T11:55:00Z'},
    {...fix,deviceId:10,fixTime:'2025-06-07T12:00:00Z'},
  ],[{externalDeviceId:7,vehicleId:'fleet-a'},{externalDeviceId:9,vehicleId:'fleet-b'},
    {externalDeviceId:9,vehicleId:'fleet-c'},{externalDeviceId:10,vehicleId:'fleet-d'}],now,300_000);
  assert.deepEqual(results,[{source:'traccar',vehicleId:'fleet-a',recordedAt:'2025-06-08T11:59:00.000Z',latitude:47,longitude:24.5}]);
});

test('Accident Assist creates both localized PDF files and remains compatible with existing encrypted drafts',async()=>{
  const incident:Incident={vehicleId:'',occurredAt:'2025-06-08T08:30',notes:'Zgârieturi pe ușa din stânga.',
    location:'Timișoara',parties:'Două vehicule',insurance:'Polița în dosar',photos:[]};
  const oldDraft:Incident={vehicleId:'',occurredAt:incident.occurredAt,notes:incident.notes,photos:[]};
  const password='local testing passphrase only';
  for(const item of [oldDraft,incident]){
    const encrypted=await encryptIncident(item,password,'local-owner');
    assert.deepEqual(await decryptIncident(encrypted,password,'local-owner'),item);
  }
  for(const [language,title] of [['ro','Dosarul incidentului'],['en','Incident file']] as const){
    const pdf=await PDFDocument.load(await incidentReport(incident,'Dacia Logan',language));
    assert.equal(pdf.getTitle(),'AutoCare Premium - '+title);
    assert.ok(pdf.getPageCount()>0);
  }
});
