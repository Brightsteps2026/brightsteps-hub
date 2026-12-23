-- Second canteen reminder: a friendly reminder, not "we have not received" (Myri, 23 Dec 2026). Hub notice text.
do $do$
declare f text; r text[]; i int;
begin
  f := pg_get_functiondef('public.canteen_payment_reminder(date,boolean,text)'::regprocedure);
  if position('friendly reminder' in f) > 0 then return; end if;
  r := array[
    '''Dear Parents, we have not yet received the canteen payment for '' || u.fname || '' for '' || m_en || ''. Payment is due by ''', '''Dear Parents, this is a friendly reminder that the canteen fee for '' || u.fname || '' for '' || m_en || '' is still to be paid. We would be grateful if you could complete the payment by ''',
    '''Chers parents, nous n''''avons pas encore reçu le paiement de la cantine de '' || m_fr || '' pour '' || u.fname || ''. Le paiement est dû au plus tard le ''', '''Chers parents, nous nous permettons de vous rappeler que les frais de cantine de '' || m_fr || '' pour '' || u.fname || '' restent à régler. Nous vous remercions de bien vouloir effectuer le paiement au plus tard le '''
  ];
  for i in 1..2 loop
    if position(r[2*i-1] in f) = 0 then raise exception 'text not found (%)', i; end if;
    f := replace(f, r[2*i-1], r[2*i]);
  end loop;
  execute f;
end $do$;
