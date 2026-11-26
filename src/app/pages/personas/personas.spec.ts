/// <reference types="jasmine" />
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { MessageService } from 'primeng/api';
import { strFromU8, unzipSync } from 'fflate';
import { DOCUMENT_TYPES, GENDERS } from '@/app/services/models';
import { PersonService } from '@/app/services/person.service';
import { Personas } from './personas';

describe('Personas Component - Búsqueda de trabajadores', () => {
    let component: Personas;
    let personService: PersonService;
    let messageService: MessageService;

    beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({
            imports: [Personas],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                providePrimeNG()
            ]
        });

        personService = TestBed.inject(PersonService);

        // Limpiar y configurar trabajadores específicos para pruebas de búsqueda
        const p1 = personService.add(
            {
                firstName: 'Esperanza',
                lastName: 'Gómez',
                secondLastName: 'Valero',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-77888999',
                birthDate: '1988-03-14',
                gender: GENDERS[0],
                phone: '+58 412 1111111',
                address: 'Av. Libertador',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: ''
            },
            'Admin'
        );

        // Trabajador cuyo teléfono contiene los dígitos '77888999'
        const p2 = personService.add(
            {
                firstName: 'Leonardo',
                lastName: 'Pérez',
                secondLastName: 'Silva',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-24123456',
                birthDate: '1992-05-10',
                gender: GENDERS[1],
                phone: '+58 414 7788899', // Dígitos que coinciden parcialmente con la cédula de Esperanza
                address: 'Av. Urdaneta',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Supervisor',
                status: 'Activo',
                notes: ''
            },
            'Admin'
        );

        const fixture = TestBed.createComponent(Personas);
        component = fixture.componentInstance;
        messageService = fixture.debugElement.injector.get(MessageService);
    });

    afterEach(() => localStorage.clear());

    it('debe filtrar trabajadores estrictamente por cédula', () => {
        component.searchTerm.set('77888999');
        const results = component.filteredPersons();

        // Debe encontrar únicamente a Esperanza (por su cédula)
        expect(results.length).toBe(1);
        expect(results[0].firstName).toBe('Esperanza');
    });

    it('debe escapar los datos del trabajador en la ficha imprimible', () => {
        const write = jasmine.createSpy('write');
        spyOn(window, 'open').and.returnValue({ document: { write, close: () => {} } } as unknown as Window);

        component.person = { ...component.persons()[0], firstName: '<img src=x onerror="alert(1)">' };
        component.documentPrefix = 'V';
        component.personalPhoneCode = '+58';
        component.personalPhoneNumber = '4121234567';
        component.homePhoneCode = '';
        component.homePhoneNumber = '';

        component.printWorkerCard();

        const html = write.calls.mostRecent().args[0] as string;
        expect(html).not.toContain('<img src=x');
        expect(html).toContain('&lt;img src=x');
    });

    it('no debe incluir un trabajador cuyo teléfono coincida con los dígitos buscados', () => {
        // Buscamos '7788899' que está en el teléfono de Leonardo (0414 7788899), pero en la cédula de Esperanza (V-77888999)
        component.searchTerm.set('7788899');
        const results = component.filteredPersons();

        // Debe encontrar a Esperanza (su cédula contiene 7788899), pero NO a Leonardo (su teléfono tiene 7788899)
        expect(results.some((p) => p.firstName === 'Leonardo')).toBeFalse();
        expect(results.some((p) => p.firstName === 'Esperanza')).toBeTrue();
    });

    it('no debe retornar resultados si se busca un número de teléfono completo', () => {
        component.searchTerm.set('414 7788899');
        const results = component.filteredPersons();

        // No debe retornar a Leonardo por teléfono ni a nadie
        expect(results.length).toBe(0);
    });

    it('debe filtrar trabajadores por nombre o apellido (con y sin acentos)', () => {
        component.searchTerm.set('esperanza');
        expect(component.filteredPersons().some((p) => p.firstName === 'Esperanza')).toBeTrue();

        component.searchTerm.set('valero');
        expect(component.filteredPersons().some((p) => p.firstName === 'Esperanza')).toBeTrue();

        component.searchTerm.set('Leonardo Perez');
        expect(component.filteredPersons().some((p) => p.firstName === 'Leonardo')).toBeTrue();
    });

    it('al buscar "2", solo debe retornar cédulas que EMPIECEN por 2, no las que tengan 2 en otra posición', () => {
        component.searchTerm.set('2');
        const results = component.filteredPersons();

        // Debe incluir los que empiezan por 2 (por ejemplo V-24123456, V-20516884, V-22109876)
        expect(results.length).toBeGreaterThan(0);
        for (const person of results) {
            const digits = person.documentNumber.replace(/\D/g, '');
            expect(digits.startsWith('2')).toBeTrue();
        }

        // Cédulas como V-18745632 (termina en 2) o V-14238907 (tiene 2 en el medio) NO deben aparecer
        expect(results.some((p) => p.documentNumber === 'V-18745632')).toBeFalse();
        expect(results.some((p) => p.documentNumber === 'V-14238907')).toBeFalse();
    });

    it('al buscar "22", solo debe retornar cédulas que EMPIECEN por 22', () => {
        component.searchTerm.set('22');
        const results = component.filteredPersons();

        expect(results.length).toBeGreaterThan(0);
        for (const person of results) {
            const digits = person.documentNumber.replace(/\D/g, '');
            expect(digits.startsWith('22')).toBeTrue();
        }

        // Cédula V-24123456 o V-20516884 empiezan por 24 y 20, no por 22
        expect(results.some((p) => p.documentNumber === 'V-24123456')).toBeFalse();
        expect(results.some((p) => p.documentNumber === 'V-20516884')).toBeFalse();
        // Cédula V-22109876 sí empieza por 22
        expect(results.some((p) => p.documentNumber === 'V-22109876')).toBeTrue();
    });

    it('al buscar "10", no debe coincidir si 10 está en el medio de la cédula', () => {
        component.searchTerm.set('10');
        const results = component.filteredPersons();

        // V-22109876 tiene '10' en el medio, pero NO empieza por 10: NO debe aparecer
        expect(results.some((p) => p.documentNumber === 'V-22109876')).toBeFalse();
        // V-16432109 tiene '10' al final, NO debe aparecer
        expect(results.some((p) => p.documentNumber === 'V-16432109')).toBeFalse();
    });

    it('debe avisar inmediatamente cuando el nombre personal es inválido', () => {
        const notify = spyOn(messageService, 'add');
        component.editPerson(personService.persons()[0]);
        component.person.firstName = '123';

        component.onFirstNameChange();

        expect(component.firstNameError()).toContain('solo puede contener letras');
        expect(notify).toHaveBeenCalledWith(
            jasmine.objectContaining({
                severity: 'error',
                summary: 'Primer nombre inválido'
            })
        );
    });

    it('debe avisar inmediatamente cuando el año académico es imposible', () => {
        const notify = spyOn(messageService, 'add');
        component.editPerson(personService.persons()[0]);
        component.addAcademicTitle();
        component.person.academicData!.titles[0].completionYear = '1800';

        component.onCompletionYearChange(0);

        expect(component.completionYearError(0)).toContain('El año debe estar entre');
        expect(notify).toHaveBeenCalledWith(
            jasmine.objectContaining({
                severity: 'error',
                summary: 'Año de culminación inválido'
            })
        );
    });

    it('debe guardar los cambios del trabajador', () => {
        const person = personService.persons()[0];
        component.editPerson(person);
        component.person.firstName = 'Actualizado';
        component.person.familyData!.maritalStatus = 'Soltero/a';
        component.person.email = 'persona@dominio.com';
        component.person.laborData!.administrativeState = 'Distrito Capital';
        component.person.laborData!.physicalLocation = 'Torre Ministerial, piso 3';
        component.person.laborData!.officePhoneCode = '0212';
        component.person.laborData!.officePhone = '5551234';
        component.person.housingData!.municipality = 'Libertador';
        component.person.housingData!.parish = 'El Recreo';
        component.person.housingData!.thoroughfareType = 'Avenida';
        component.person.housingData!.referencePoint = 'Frente a la plaza Bolívar';
        component.person.academicData!.continueStudies = 'No';

        component.savePerson();

        expect(component.personDialog).toBeFalse();
        expect(personService.persons().find((item) => item.id === person.id)?.firstName).toBe('Actualizado');
    });

    it('no debe guardar si no se indica si desea continuar sus estudios', () => {
        const notify = spyOn(messageService, 'add');
        const person = personService.persons()[0];
        component.editPerson(person);
        component.person.familyData!.maritalStatus = 'Soltero/a';
        component.person.email = 'continuar@dominio.com';
        component.person.laborData!.administrativeState = 'Distrito Capital';
        component.person.laborData!.physicalLocation = 'Torre Ministerial, piso 3';
        component.person.laborData!.officePhoneCode = '0212';
        component.person.laborData!.officePhone = '5551234';
        component.person.housingData!.municipality = 'Libertador';
        component.person.housingData!.parish = 'El Recreo';
        component.person.housingData!.thoroughfareType = 'Avenida';
        component.person.housingData!.referencePoint = 'Frente a la plaza Bolívar';
        component.person.academicData!.continueStudies = '';

        component.savePerson();

        expect(component.personDialog).toBeTrue();
        expect(component.activeEditTab).toBe('6');
        expect(notify).toHaveBeenCalledWith(
            jasmine.objectContaining({
                severity: 'error',
                summary: 'Datos académicos incompletos'
            })
        );
    });

    it('debe bloquear el guardado de un menor de 9 años sin representante verificado en Sigefirrhh', () => {
        const person = personService.persons()[0];
        component.editPerson(person);
        component.person.familyMembers = [
            {
                hasDocument: true,
                hasDisability: false,
                hasAllergies: false,
                adoptedOrFoster: false,
                firstName: 'Camila',
                lastName: 'Gómez',
                gender: 'Femenino',
                birthDate: '2022-03-15',
                maritalStatus: 'Soltero/a',
                relationship: 'Hijo/a',
                personalPhoneCode: '0412',
                personalPhone: '5550000',
                email: 'camila@dominio.com',
                laterality: 'Diestro',
                documentType: 'V',
                documentNumber: '30123456'
            }
        ];

        const validate = (component as unknown as { validateFamilyMembers(): string | null }).validateFamilyMembers();

        expect(validate).toContain('documento del representante');
        expect(component.familyMemberMedicalAllowed(component.person.familyMembers![0])).toBeFalse();
    });

    it('debe habilitar la atención médica cuando el representante está ACTIVO en Sigefirrhh', () => {
        const person = personService.persons()[0];
        component.editPerson(person);
        component.person.familyMembers = [
            {
                hasDocument: true,
                hasDisability: false,
                hasAllergies: false,
                adoptedOrFoster: false,
                firstName: 'Camila',
                lastName: 'Gómez',
                gender: 'Femenino',
                birthDate: '2022-03-15',
                maritalStatus: 'Soltero/a',
                relationship: 'Hijo/a',
                personalPhoneCode: '0412',
                personalPhone: '5550000',
                email: 'camila@dominio.com',
                laterality: 'Diestro',
                documentType: 'V',
                documentNumber: '30123456',
                representativeDocumentType: 'V',
                representativeDocumentNumber: '77888999'
            }
        ];

        component.verifyFamilyMemberRepresentative(0);

        const member = component.person.familyMembers![0];
        expect(member.representativeName).toBe('Esperanza Gómez Valero');
        expect(member.representativeStatus).toBe('ACTIVO');
        expect(member.identitySource).toBe('SIGEFIRRHH');
        expect(member.medicalAttentionEnabled).toBeTrue();
        expect(component.familyMemberMedicalAllowed(member)).toBeTrue();
        expect((component as unknown as { validateFamilyMembers(): string | null }).validateFamilyMembers()).toBeNull();
    });

    it('debe rechazar como representante a un trabajador EGRESADO', () => {
        const egressed = personService.add(
            {
                firstName: 'Pedro',
                lastName: 'Colmenares',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-11567890',
                birthDate: '1975-01-10',
                gender: GENDERS[1],
                phone: '+58 412 9999999',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Egresado',
                notes: ''
            },
            'Admin'
        );
        const person = personService.persons().find((item) => item.id !== egressed.id)!;
        component.editPerson(person);
        component.person.familyMembers = [
            {
                hasDocument: true,
                hasDisability: false,
                hasAllergies: false,
                adoptedOrFoster: false,
                firstName: 'Camila',
                lastName: 'Gómez',
                gender: 'Femenino',
                birthDate: '2022-03-15',
                documentType: 'V',
                documentNumber: '30123456',
                representativeDocumentType: 'V',
                representativeDocumentNumber: '11567890'
            }
        ];

        component.verifyFamilyMemberRepresentative(0);

        const member = component.person.familyMembers![0];
        expect(member.representativeName).toBeFalsy();
        expect(member.medicalAttentionEnabled).toBeFalsy();
        expect(component.familyMemberMedicalAllowed(member)).toBeFalse();
    });

    it('debe consultar el documento de un mayor de 9 años en la data SAIME', () => {
        const person = personService.persons()[0];
        component.editPerson(person);
        component.person.familyMembers = [
            {
                hasDocument: true,
                hasDisability: false,
                hasAllergies: false,
                adoptedOrFoster: false,
                firstName: '',
                lastName: '',
                gender: '',
                birthDate: '2010-01-01',
                documentType: 'V',
                documentNumber: '24123456'
            }
        ];

        component.lookupFamilyMemberInSaime(0);

        const member = component.person.familyMembers![0];
        expect(member.firstName).toBe('Leonardo');
        expect(member.lastName).toBe('Pérez');
        expect(member.identitySource).toBe('SAIME');
    });

    it('debe usar las listas oficiales de discapacidad, tallas y sangre', () => {
        expect(component.disabilityTypeOptions.map((option) => option.value)).toContain('Músculo esquelética');
        expect(component.disabilityGradeOptions.map((option) => option.value)).toEqual(['Leve', 'Moderado', 'Grave', 'Completo']);
        expect(component.bloodTypeOptions.map((option) => option.value)).toContain('Desconoce');
        expect(component.shirtSizeOptions.map((option) => option.value)).toContain('XS');
        expect((component.shoeSizeOptions.map((option) => option.value) as readonly string[])).not.toContain('41');
    });

    it('debe exportar toda la información familiar en Excel', async () => {
        personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Hijos',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-88888888',
                birthDate: '1988-03-14',
                gender: GENDERS[0],
                phone: '+58 412 1111111',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                familyData: {
                    maritalStatus: 'Soltero/a',
                    numberOfChildren: 2
                },
                familyMembers: [
                    {
                        hasDocument: false,
                        firstName: 'Dato de hijo exportado',
                        birthDate: '2020-01-01',
                        relationship: 'Hijo/a',
                        hasDisability: false,
                        hasAllergies: false,
                        adoptedOrFoster: false
                    }
                ]
            },
            'Admin'
        );
        component.searchTerm.set('Cuenta');

        const createObjectUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:excel-test');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');

        component.exportExcel();

        const file = createObjectUrl.calls.mostRecent().args[0];
        if (!(file instanceof Blob)) {
            throw new Error('La exportación no generó un archivo Excel.');
        }
        const workbook = unzipSync(new Uint8Array(await file.arrayBuffer()));
        const worksheet = strFromU8(workbook['xl/worksheets/sheet1.xml']);

        expect(worksheet).toContain('Cantidad de hijos');
        const rowsXml = worksheet.match(/<row r="\d+"[\s\S]*?<\/row>/g) ?? [];
        const targetRow = rowsXml.find((row) => row.includes('V-88888888'));
        if (!targetRow) {
            throw new Error('No se encontró el trabajador en la exportación.');
        }
        const rowNumber = /r="(\d+)"/.exec(targetRow)![1];
        const headerRow = /<row r="1">([\s\S]*?)<\/row>/.exec(worksheet)?.[1] ?? '';
        const column = /<c r="([A-Z]+)1" t="inlineStr"><is><t xml:space="preserve">Cantidad de hijos<\/t><\/is><\/c>/.exec(headerRow)?.[1];
        expect(column).toBeDefined();
        expect(targetRow).toContain(`<c r="${column}${rowNumber}" t="inlineStr"><is><t xml:space="preserve">2</t></is></c>`);
        expect(targetRow).toContain('Dato de hijo exportado');
        expect(worksheet).toContain('Esperanza');
    });

    it('debe exportar todos los campos del trabajador en CSV', async () => {
        personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Completa',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-77777777',
                birthDate: '1990-06-10',
                gender: GENDERS[0],
                phone: '+58 414 2222222',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                familyData: {
                    maritalStatus: 'Casado/a',
                    numberOfChildren: 1
                },
                familyMembers: [
                    {
                        hasDocument: false,
                        firstName: 'Hija en CSV',
                        birthDate: '2018-05-01',
                        relationship: 'Hijo/a',
                        hasDisability: false,
                        hasAllergies: false,
                        adoptedOrFoster: false
                    }
                ]
            },
            'Admin'
        );
        component.searchTerm.set('Cuenta');

        const createObjectUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:csv-test');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');

        component.exportCsv();

        const file = createObjectUrl.calls.mostRecent().args[0];
        if (!(file instanceof Blob)) {
            throw new Error('La exportación no generó un archivo CSV.');
        }
        const content = await file.text();

        expect(content).toContain('"Cantidad de hijos"');
        expect(content).toContain('"Hijos registrados"');
        expect(content).toContain('"Familiares registrados"');
        expect(content).toContain('"Observaciones laborales"');
        expect(content).toContain('Hija en CSV');
        expect(content).toContain('Esperanza');
    });

    it('debe agregar y eliminar patologías crónicas', () => {
        component.addChronicPathology();
        component.addChronicPathology();
        const rows = component.person.medicalData!.chronicPathologies;
        expect(rows.length).toBe(2);

        rows[0].pathology = 'Diabetes Mellitus Tipo II';
        component.removeChronicPathology(0);

        expect(component.person.medicalData!.chronicPathologies.length).toBe(1);
        expect(component.person.medicalData!.chronicPathologies[0].pathology).toBe('');
    });

    it('debe ofrecer el catálogo de tratamientos y conservar los ya registrados', () => {
        const added = personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Tratamiento',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-44444444',
                birthDate: '1987-07-07',
                gender: GENDERS[0],
                phone: '+58 412 5555555',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                medicalData: {
                    hasOccupationalDisease: false,
                    hasDisability: false,
                    chronicPathologies: [{ pathology: 'Hipertensión Arterial', treatment: 'Losartán', observation: '' }]
                }
            },
            'Admin'
        );

        expect(component.treatmentOptions.length).toBeGreaterThan(1000);

        component.editPerson(added);

        expect(component.chronicTreatmentOptions.some((option) => option.value === 'Losartán')).toBeTrue();
    });

    it('debe validar el contacto de emergencia cuando se empieza a llenar', () => {
        component.submitted = true;
        component.person.medicalData!.emergencyContactName = 'Ana Silva';

        expect(component.emergencyContactError(1)).toContain('parentesco');

        component.person.medicalData!.emergencyContactRelationship = 'Madre';
        component.emergencyPhoneCode = '0422';
        component.emergencyPhoneNumber = '1234567';

        expect(component.emergencyContactError(1)).toBe('');
        expect(component.emergencyContactError(2)).toBe('');
    });

    it('debe rechazar nombres con números en los contactos de emergencia y filtrarlos al escribir', () => {
        component.submitted = true;
        component.person.medicalData!.emergencyContactName = 'Ana 123';
        component.person.medicalData!.emergencyContactRelationship = 'Madre';
        component.emergencyPhoneCode = '0422';
        component.emergencyPhoneNumber = '1234567';

        expect(component.emergencyContactError(1)).toContain('solo puede contener letras');

        component.onEmergencyContactNameChange(1, 'Ana 123');
        expect(component.person.medicalData!.emergencyContactName).toBe('Ana ');
        expect(component.emergencyContactError(1)).toBe('');
    });

    it('debe exportar las patologías crónicas y el parentesco del segundo contacto en CSV', async () => {
        personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Medica',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-66666666',
                birthDate: '1985-02-20',
                gender: GENDERS[0],
                phone: '+58 416 3333333',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                medicalData: {
                    hasOccupationalDisease: false,
                    hasDisability: false,
                    chronicPathologies: [{ pathology: 'Hipertensión Arterial', treatment: 'Losartán', observation: 'Control mensual' }],
                    secondaryEmergencyContactRelationship: 'Hermano(a)'
                }
            },
            'Admin'
        );
        component.searchTerm.set('Medica');

        const createObjectUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:csv-medica');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');

        component.exportCsv();

        const file = createObjectUrl.calls.mostRecent().args[0];
        if (!(file instanceof Blob)) {
            throw new Error('La exportación no generó un archivo CSV.');
        }
        const content = await file.text();

        expect(content).toContain('"Patologías crónicas"');
        expect(content).toContain('Hipertensión Arterial');
        expect(content).toContain('Parentesco del contacto de emergencia secundario');
        expect(content).toContain('Hermano(a)');
    });

    it('debe agregar y eliminar títulos académicos', () => {
        component.addAcademicTitle();
        component.addAcademicTitle();
        const titles = component.person.academicData!.titles;
        expect(titles.length).toBe(2);

        titles[0].academicLevel = 'Universitario';
        component.removeAcademicTitle(1);

        expect(component.person.academicData!.titles.length).toBe(1);
        expect(component.person.academicData!.titles[0].academicLevel).toBe('Universitario');
    });

    it('debe exigir nivel y graduación en un título iniciado', () => {
        component.addAcademicTitle();
        component.person.academicData!.titles[0].specialty = 'Contaduría';
        component.submitted = true;

        expect(component.academicTitleError(0)).toContain('nivel académico');

        component.person.academicData!.titles[0].academicLevel = 'Universitario';
        expect(component.academicTitleError(0)).toContain('graduado');

        component.person.academicData!.titles[0].graduated = true;
        expect(component.academicTitleError(0)).toBe('');
    });

    it('debe exportar los títulos académicos en CSV', async () => {
        personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Academica',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-55555555',
                birthDate: '1989-09-09',
                gender: GENDERS[0],
                phone: '+58 424 4444444',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                academicData: {
                    titles: [{ academicLevel: 'Postgrado', specialty: 'Gerencia', graduated: true, university: 'Universidad Central de Venezuela', completionYear: '2015' }],
                    continueStudies: 'Sí'
                }
            },
            'Admin'
        );
        component.searchTerm.set('Academica');

        const createObjectUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:csv-academica');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');

        component.exportCsv();

        const file = createObjectUrl.calls.mostRecent().args[0];
        if (!(file instanceof Blob)) {
            throw new Error('La exportación no generó un archivo CSV.');
        }
        const content = await file.text();

        expect(content).toContain('"Títulos académicos"');
        expect(content).toContain('Postgrado (Gerencia) Graduado(a) Universidad Central de Venezuela 2015');
    });

    it('debe exportar los servicios básicos detallados en CSV', async () => {
        personService.add(
            {
                firstName: 'Cuenta',
                lastName: 'Servicios',
                documentType: DOCUMENT_TYPES[0],
                documentNumber: 'V-55555555',
                birthDate: '1989-09-09',
                gender: GENDERS[0],
                phone: '+58 424 4444444',
                address: '',
                city: 'Caracas',
                department: 'Distrito Capital',
                type: 'Analista',
                status: 'Activo',
                notes: '',
                housingData: {
                    hasBasicServices: true,
                    basicServices: ['Agua', 'Gas']
                }
            },
            'Admin'
        );
        component.searchTerm.set('Servicios');

        const createObjectUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:csv-servicios');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');

        component.exportCsv();

        const file = createObjectUrl.calls.mostRecent().args[0];
        if (!(file instanceof Blob)) {
            throw new Error('La exportación no generó un archivo CSV.');
        }
        const content = await file.text();

        expect(content).toContain('"Servicios básicos disponibles"');
        expect(content).toContain('"Agua; Gas"');
    });
});
