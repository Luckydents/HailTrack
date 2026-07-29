-- Tarifa nueva de golpes y colisiones: entra XXS y la escala pasa de 6 a 7
-- niveles. XXS 60 · XS 80 · S 120 · M 180 · L 280 · XL 380 · XXL 430.
--
-- El tamaño S es nuevo (10 cm / 1,5 h / 120 €). Los demás conservan su precio,
-- pero se renombran y suben de número: la XS de antes (3 cm, 45 min, 60 €) es
-- la XXS de ahora, y la S de antes (5 cm, 1 h, 80 €) es la XS de ahora.
--
-- Por eso hay que reescribir las líneas ya guardadas: si no, una línea con
-- tamano='s' pasaría a valer 120 € en vez de los 80 € con los que se
-- presupuestó, y su nivel apuntaría a otro precio. El subtotal guardado
-- (subtotal_panel) no se toca; solo se corrigen tamaño y nivel para que
-- coincidan con lo que se cobró.
--
-- Nota: un nivel puesto a mano por el técnico (distinto del que toca al tamaño)
-- se pierde en la conversión. Son pocas líneas y el importe cobrado se respeta.

-- 1) Nombres del modelo de 4 niveles, anteriores a xs…xxl.
update public.presupuesto_lineas set tamano = 'xs'  where tamano = 'pequeno';
update public.presupuesto_lineas set tamano = 'm'   where tamano = 'mediano';
update public.presupuesto_lineas set tamano = 'l'   where tamano = 'grande';
update public.presupuesto_lineas set tamano = 'xl'  where tamano = 'muy_grande';

-- 2) Desplazamiento de la escala de 6 niveles. En orden descendente para no
--    pisar un valor que todavía no se ha convertido (s -> xs con xs ya libre).
update public.presupuesto_lineas set tamano = 'xxs' where tamano = 'xs';
update public.presupuesto_lineas set tamano = 'xs'  where tamano = 's';

-- 3) El nivel vuelve a ser el que le toca al tamaño en la tarifa nueva.
update public.presupuesto_lineas
set nivel = case tamano
      when 'xxs' then 1
      when 'xs'  then 2
      when 's'   then 3
      when 'm'   then 4
      when 'l'   then 5
      when 'xl'  then 6
      when 'xxl' then 7
    end
where tamano is not null;
