# Nota de investigación: flujo de CMA, estados para acompañantes y marco de información

Versión 0.1 · 2026-12-19 · Estado: **Investigación** (no son decisiones ni alcance). Sirve para orientar las preguntas clínicas a Mauricio y la configuración del catálogo base ([DEVELOPMENT_PLAN §3](../DEVELOPMENT_PLAN.md#3-qué-depende-de-las-observaciones-clínicas)).

Leyenda: **[V]** dato comprobado en la fuente enlazada; **[I]** inferencia nuestra, por validar.

## 1. Circuito del paciente en CMA

- [V] La guía *Unidad de Cirugía Mayor Ambulatoria: estándares y recomendaciones* del Ministerio de Sanidad (2008) describe este circuito: selección, llamada previa (24-48 h), recepción y preparación, intervención, recuperación postanestésica (no siempre obligatoria), readaptación al medio, alta y control telefónico en las primeras 24 h. Prevé un adulto responsable durante la readaptación, el traslado y las 24 h siguientes, y que las instrucciones de alta se entreguen al paciente y al acompañante. [Guía (PDF)](https://vsf-iwsold-pre-portal.sanidad.gob.es/areas/calidadAsistencial/excelenciaClinica/docs/guiaCMA.pdf)
- **Límite:** el propio Ministerio aclara que sus estándares y recomendaciones **no son normativos** ([Ministerio de Sanidad](https://www.sanidad.gob.es/areas/calidadAsistencial/excelenciaClinica/home.htm)). La guía **no fija duraciones por fase**. Los tiempos deben observarse en cada clínica.
- [V] Escalas de alta que se citan en ese circuito: Aldrete modificado, Chung y PADSS. En el estudio original, PADSS ≥ 9 se evaluó junto con criterios clínicos de alta; la puntuación por sí sola no basta para declarar al paciente listo para irse a casa. [Chung 1995](https://pubmed.ncbi.nlm.nih.gov/8534468/)
- [V] Dato de contexto: una unidad española midió en cirugía ginecológica una estancia total de unos 160 min, con 19,7 min de intervención (302 pacientes). **Límite:** es una sola unidad y una sola especialidad, así que no se puede generalizar a Valencia. [NURE Investigación](https://dialnet.unirioja.es/descarga/articulo/8101180.pdf)

## 2. Avisos a familiares: qué se ha estudiado

- [V] Ensayo aleatorizado de Howe et al. (2021, n=115): tres avisos por buscapersonas. La ansiedad media fue de 2,48 frente a 3,12 (escala 0-5). **Límites:** cirugía ortopédica y de trauma hospitalaria, no CMA; avisos por buscapersonas; los autores califican la diferencia de pequeña y no cuantifican su importancia clínica. No valida el catálogo ni el efecto de WardBell. [Ensayo](https://institutionalrepository.aah.org/cgi/viewcontent.cgi?article=1805&context=jpcrr)
- [V] CHUM, Montreal (Mignault et al., 2022): SMS automáticos sin datos médicos en la llegada, la entrada en quirófano, el fin de la cirugía con paso a recuperación y el alta o traslado. **Límites:** fue una iniciativa de mejora sin grupo de control y la encuesta la respondió el 34 % de quienes recibieron mensajes. El 8,2/10 es ansiedad reducida *percibida*, no una comparación experimental. [Estudio](https://periop.jmir.org/2022/1/e36208/)
- [V] Productos y centros públicos usan hitos parecidos: Stanford Children's (in procedure room, start, finish, out of room, in PACU, ready); Vocera Ease (la página consultada documenta plantillas e invitación por SMS; no permite saber si tiene o no un catálogo fijo). [Stanford](https://deprod.stanfordchildrens.org/content/dam/sch/content-public/pdf/osc/tracking.pdf) · [Vocera Ease](https://www.stryker.com/us/en/acute-care/products/vocera-ease.html)

## 3. Catálogo de partida (inferencia por validar)

[I] Lista de trabajo para revisar con Mauricio y con la supervisora de cada clínica. **No es una decisión ni está respaldada por las fuentes anteriores**, que solo muestran hitos parecidos en otros contextos:

1. Admitido.
2. En preparación.
3. En quirófano.
4. Intervención finalizada; pasa a recuperación.
5. En readaptación (opcional según la clínica).
6. Puede pasar el acompañante / preparado para el alta.
7. Alta.
8. Se alarga; seguimos informando (sin motivo).

Se evitan los estados intraoperatorios finos (incisión, cierre), porque se acercan a información clínica ([D-003](../DECISION_LOG.md#d-003)).

## 4. Ley 41/2002, artículo 5

- [V] El titular del derecho a la información es el paciente. Las personas vinculadas a él por razones familiares o de hecho son informadas en la medida en que el paciente lo permita, de forma expresa o tácita (5.1). Cuando, según el criterio del médico que le atiende, el paciente no es capaz de entender la información, se informa también a las personas vinculadas (5.3). [BOE, Ley 41/2002](https://www.boe.es/buscar/act.php?id=BOE-A-2002-22188)
- [I] Exigir la **autorización expresa** del paciente para que alguien reciba avisos de WardBell es una **decisión prudente de producto**, más estricta que la ley, y no una exigencia literal del artículo 5. El flujo del paciente que no puede comprender queda fuera del piloto ([D-024](../DECISION_LOG.md#d-024)) y en manos de la revisión clínica y legal ([Q-24](../RISKS_AND_OPEN_QUESTIONS.md#q-24)).
- [I] Que un estado sea logístico no lo saca de la categoría de dato de salud del RGPD ([marco técnico §0](../TECHNICAL_FRAMEWORK_ES.md#0-punto-de-partida)).

## 5. Código abierto de referencia

[V] No se encontraron proyectos maduros de avisos quirúrgicos a familias. Solo aparecen ejercicios formativos (Chingu Voyage 56, licencia MIT, 0-2 estrellas) con estados parecidos y sin modelo de seguridad. Sirven como vocabulario, no como dependencia.

## 6. Huecos

No se ha encontrado documentación de ASECMA, ninguna paleta de colores estándar para tableros ni duraciones oficiales por fase.
