package com.example.gym.service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.entity.Account;
import com.example.gym.entity.AccountCharge;
import com.example.gym.entity.AccountPayment;
import com.example.gym.entity.Client;
import com.example.gym.model.AccountStatus;
import com.example.gym.model.PaymentMethod;
import com.example.gym.repository.AccountChargeRepository;
import com.example.gym.repository.AccountPaymentRepository;
import com.example.gym.repository.AccountRepository;
import com.lowagie.text.Chunk;
import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;

/**
 * PDFs for a client with an account: the statement (what they took and what they paid) and the receipt
 * of one payment ("Recibo de pago", see docs/comprobantes-cuentas-tienda.md). Both are internal documents
 * of the shop, not a SUNAT boleta/factura, and say so. The shop's name and RUC come from the shop's
 * data (StoreSettingsService); the RUC is shown only when it is set.
 */
@Service
public class AccountPdfService {

    private static final ZoneId ZONE = ZoneId.of("America/Lima");
    private static final Locale ES_PE = Locale.forLanguageTag("es-PE");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy", ES_PE);
    private static final DateTimeFormatter DAY_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", ES_PE);
    private static final DateTimeFormatter LONG_DAY = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", ES_PE);

    // Sober palette taken from docs/maqueta-boleta.html.
    private static final Color INK = new Color(0x20, 0x27, 0x25);
    private static final Color MUTED = new Color(0x69, 0x73, 0x6e);
    private static final Color LINE = new Color(0xdc, 0xe5, 0xdf);
    private static final Color SOFT = new Color(0xf3, 0xf6, 0xf4);
    private static final Color ACCENT = new Color(0x19, 0x4c, 0x3b);

    private static final Font BRAND = new Font(Font.HELVETICA, 16, Font.BOLD, INK);
    private static final Font DOC_TITLE = new Font(Font.HELVETICA, 11, Font.BOLD, ACCENT);
    private static final Font TEXT = new Font(Font.HELVETICA, 10, Font.NORMAL, INK);
    private static final Font TEXT_BOLD = new Font(Font.HELVETICA, 10, Font.BOLD, INK);
    private static final Font SMALL = new Font(Font.HELVETICA, 8, Font.NORMAL, MUTED);
    private static final Font LABEL = new Font(Font.HELVETICA, 8, Font.BOLD, MUTED);
    private static final Font BIG = new Font(Font.HELVETICA, 22, Font.BOLD, INK);

    private final AccountRepository accountRepository;
    private final AccountChargeRepository chargeRepository;
    private final AccountPaymentRepository paymentRepository;
    private final StoreSettingsService storeSettings;

    public AccountPdfService(
            AccountRepository accountRepository,
            AccountChargeRepository chargeRepository,
            AccountPaymentRepository paymentRepository,
            StoreSettingsService storeSettings) {
        this.accountRepository = accountRepository;
        this.chargeRepository = chargeRepository;
        this.paymentRepository = paymentRepository;
        this.storeSettings = storeSettings;
    }

    /** Statement of one account: every product taken (annulled ones left out), every payment, the balance. */
    @Transactional(readOnly = true)
    public byte[] statement(Long accountId) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada"));
        List<AccountCharge> charges = chargeRepository.findByAccountIdOrderByCreatedAtDesc(accountId).stream()
                .filter(charge -> !charge.isVoided())
                .toList()
                .reversed();
        List<AccountPayment> payments = paymentRepository.findByAccountIdOrderByCreatedAtDesc(accountId).reversed();
        Client client = account.getClient();

        return render(document -> {
            header(document, "ESTADO DE CUENTA", "Cuenta N.º " + String.format("%06d", account.getId()));

            PdfPTable info = twoColumns();
            infoRow(info, "Cliente", fullName(client));
            if (client.getPhone() != null) {
                infoRow(info, "Teléfono", client.getPhone());
            }
            infoRow(info, "Cuenta abierta", DAY.format(account.getOpenedAt().atZone(ZONE)));
            infoRow(info, "Fecha de pago", LONG_DAY.format(account.getDueDate()));
            infoRow(info, "Estado", statusLabel(account.getStatus()));
            document.add(info);

            document.add(sectionTitle("Productos"));
            PdfPTable table = new PdfPTable(new float[] {2.2f, 5f, 1.2f, 2.2f});
            table.setWidthPercentage(100);
            headerCells(table, "Fecha", "Producto", "Cant.", "Importe");
            if (charges.isEmpty()) {
                emptyRow(table, 4, "Sin productos cargados.");
            }
            for (AccountCharge charge : charges) {
                bodyCell(table, DAY.format(charge.getCreatedAt().atZone(ZONE)), Element.ALIGN_LEFT);
                bodyCell(table, charge.getProductName(), Element.ALIGN_LEFT);
                bodyCell(table, String.valueOf(charge.getQuantity()), Element.ALIGN_RIGHT);
                bodyCell(table, money(charge.getAmount()), Element.ALIGN_RIGHT);
            }
            document.add(table);

            document.add(sectionTitle("Pagos"));
            PdfPTable paymentsTable = new PdfPTable(new float[] {2.2f, 6.2f, 2.2f});
            paymentsTable.setWidthPercentage(100);
            headerCells(paymentsTable, "Fecha", "Método", "Monto");
            if (payments.isEmpty()) {
                emptyRow(paymentsTable, 3, "Aún no hay pagos.");
            }
            for (AccountPayment payment : payments) {
                bodyCell(paymentsTable, DAY.format(payment.getCreatedAt().atZone(ZONE)), Element.ALIGN_LEFT);
                bodyCell(paymentsTable, methodLabel(payment), Element.ALIGN_LEFT);
                bodyCell(paymentsTable, money(payment.getAmount()), Element.ALIGN_RIGHT);
            }
            document.add(paymentsTable);

            PdfPTable totals = new PdfPTable(new float[] {6f, 2.5f});
            totals.setWidthPercentage(55);
            totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
            totals.setSpacingBefore(14);
            totalRow(totals, "Total cargado", money(account.getChargedTotal()), false);
            totalRow(totals, "Total pagado", money(account.getPaidTotal()), false);
            totalRow(totals, "Saldo pendiente", money(account.getBalance()), true);
            document.add(totals);

            footer(document);
        });
    }

    /** Record of one payment: amount, method and the balance that was left. */
    @Transactional(readOnly = true)
    public byte[] receipt(Long accountId, Long paymentId) {
        AccountPayment payment = paymentRepository.findById(paymentId)
                .filter(p -> p.getAccount().getId().equals(accountId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pago no encontrado"));
        Account account = payment.getAccount();
        Client client = account.getClient();

        return render(document -> {
            header(document, "RECIBO DE PAGO", "N.º " + String.format("%06d", payment.getId()));

            PdfPTable amountBox = new PdfPTable(1);
            amountBox.setWidthPercentage(100);
            PdfPCell cell = new PdfPCell();
            cell.setBackgroundColor(SOFT);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(14);
            cell.addElement(new Paragraph("IMPORTE RECIBIDO", LABEL));
            cell.addElement(new Paragraph(money(payment.getAmount()), BIG));
            amountBox.addCell(cell);
            amountBox.setSpacingAfter(12);
            document.add(amountBox);

            PdfPTable info = twoColumns();
            infoRow(info, "Cliente", fullName(client));
            infoRow(info, "Fecha", DAY_TIME.format(payment.getCreatedAt().atZone(ZONE)));
            infoRow(info, "Método", methodLabel(payment));
            if (payment.getBalanceAfter() != null) {
                infoRow(info, "Saldo pendiente después del pago", money(payment.getBalanceAfter()));
            }
            if (payment.getCreatedBy() != null) {
                infoRow(info, "Atendido por", payment.getCreatedBy().getName());
            }
            document.add(info);

            if (payment.getBalanceAfter() != null && payment.getBalanceAfter().signum() == 0) {
                PdfPTable paid = new PdfPTable(1);
                paid.setWidthPercentage(100);
                paid.setSpacingBefore(12);
                PdfPCell paidCell = new PdfPCell(new Phrase("CUENTA PAGADA POR COMPLETO", DOC_TITLE));
                paidCell.setBorder(Rectangle.BOX);
                paidCell.setBorderColor(ACCENT);
                paidCell.setHorizontalAlignment(Element.ALIGN_CENTER);
                paidCell.setPadding(8);
                paid.addCell(paidCell);
                document.add(paid);
            }


            footer(document);
        });
    }

    // ---- layout helpers ----

    private interface Content {
        void write(Document document) throws Exception;
    }

    private byte[] render(Content content) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A5, 36, 36, 36, 36);
        try {
            PdfWriter.getInstance(document, out);
            document.open();
            content.write(document);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo generar el PDF", ex);
        } finally {
            if (document.isOpen()) {
                document.close();
            }
        }
        return out.toByteArray();
    }

    /** Shop (name, RUC if set) on the left; boxed document title and number on the right, as in the mock-up. */
    private void header(Document document, String title, String number) throws Exception {
        PdfPTable top = new PdfPTable(new float[] {5f, 4f});
        top.setWidthPercentage(100);

        String shopName = storeSettings.name();
        String shopRuc = storeSettings.ruc();
        PdfPCell shop = new PdfPCell();
        shop.setBorder(Rectangle.NO_BORDER);
        shop.addElement(new Paragraph(shopName, BRAND));
        if (shopRuc != null) {
            shop.addElement(new Paragraph("RUC: " + shopRuc, SMALL));
        }
        top.addCell(shop);

        PdfPCell doc = new PdfPCell();
        doc.setBorder(Rectangle.BOX);
        doc.setBorderColor(LINE);
        doc.setPadding(8);
        Paragraph docTitle = new Paragraph(title, DOC_TITLE);
        docTitle.setAlignment(Element.ALIGN_CENTER);
        Paragraph docNumber = new Paragraph(number, SMALL);
        docNumber.setAlignment(Element.ALIGN_CENTER);
        Paragraph docNote = new Paragraph("Documento interno", SMALL);
        docNote.setAlignment(Element.ALIGN_CENTER);
        doc.addElement(docTitle);
        doc.addElement(docNumber);
        doc.addElement(docNote);
        top.addCell(doc);
        document.add(top);

        Paragraph generated = new Paragraph("Emitido el " + LONG_DAY.format(LocalDate.now(ZONE)), SMALL);
        generated.setSpacingBefore(10);
        generated.setSpacingAfter(10);
        document.add(generated);
    }

    private void footer(Document document) throws Exception {
        Paragraph note = new Paragraph(
                "Documento interno de " + storeSettings.name() + " para el cliente. No es boleta ni factura "
                        + "ni comprobante validado por SUNAT.", SMALL);
        note.setSpacingBefore(18);
        note.setAlignment(Element.ALIGN_CENTER);
        document.add(note);
        developerMark(document);
    }

    /** Small developer signature (Nnvy) under the footer note. Skipped quietly if the image is missing. */
    private void developerMark(Document document) {
        try (InputStream in = getClass().getResourceAsStream("/pdf/nnvy-horizontal.png")) {
            if (in == null) {
                return;
            }
            Image mark = Image.getInstance(in.readAllBytes());
            mark.scaleToFit(54, 20);
            mark.setAlignment(Image.ALIGN_CENTER);
            mark.setSpacingBefore(14);
            document.add(mark);
        } catch (Exception ignored) {
            // The signature is decorative: a missing or broken image never blocks the document.
        }
    }

    private Paragraph sectionTitle(String text) {
        Paragraph paragraph = new Paragraph(text.toUpperCase(ES_PE), LABEL);
        paragraph.setSpacingBefore(14);
        paragraph.setSpacingAfter(4);
        return paragraph;
    }

    private PdfPTable twoColumns() {
        PdfPTable table = new PdfPTable(new float[] {3.2f, 5f});
        table.setWidthPercentage(100);
        return table;
    }

    private void infoRow(PdfPTable table, String label, String value) {
        PdfPCell left = new PdfPCell(new Phrase(label, SMALL));
        PdfPCell right = new PdfPCell(new Phrase(value, TEXT));
        for (PdfPCell cell : List.of(left, right)) {
            cell.setBorder(Rectangle.BOTTOM);
            cell.setBorderColor(LINE);
            cell.setPaddingTop(5);
            cell.setPaddingBottom(6);
        }
        right.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.addCell(left);
        table.addCell(right);
    }

    private void headerCells(PdfPTable table, String... labels) {
        for (int i = 0; i < labels.length; i++) {
            PdfPCell cell = new PdfPCell(new Phrase(labels[i], LABEL));
            cell.setBorder(Rectangle.BOTTOM);
            cell.setBorderColor(LINE);
            cell.setPaddingBottom(5);
            cell.setHorizontalAlignment(i >= labels.length - 2 && i > 1 ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
            if (i == labels.length - 1) {
                cell.setHorizontalAlignment(Element.ALIGN_RIGHT);
            }
            table.addCell(cell);
        }
    }

    private void bodyCell(PdfPTable table, String text, int align) {
        PdfPCell cell = new PdfPCell(new Phrase(text, TEXT));
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderColor(LINE);
        cell.setPaddingTop(4);
        cell.setPaddingBottom(5);
        cell.setHorizontalAlignment(align);
        table.addCell(cell);
    }

    private void emptyRow(PdfPTable table, int columns, String text) {
        PdfPCell cell = new PdfPCell(new Phrase(text, SMALL));
        cell.setColspan(columns);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPaddingTop(6);
        table.addCell(cell);
    }

    private void totalRow(PdfPTable table, String label, String value, boolean strong) {
        PdfPCell left = new PdfPCell(new Phrase(label, strong ? TEXT_BOLD : TEXT));
        PdfPCell right = new PdfPCell(new Phrase(new Chunk(value, strong ? TEXT_BOLD : TEXT)));
        for (PdfPCell cell : List.of(left, right)) {
            cell.setBorder(strong ? Rectangle.TOP : Rectangle.NO_BORDER);
            cell.setBorderColor(LINE);
            cell.setPaddingTop(strong ? 6 : 3);
            cell.setPaddingBottom(3);
        }
        right.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.addCell(left);
        table.addCell(right);
    }

    // ---- text helpers ----

    private static String money(BigDecimal value) {
        BigDecimal amount = value == null ? BigDecimal.ZERO : value;
        return "S/ " + String.format(Locale.US, "%,.2f", amount);
    }

    private static String fullName(Client client) {
        return client.getFirstName() + " " + client.getLastName();
    }

    private static String statusLabel(AccountStatus status) {
        return switch (status) {
            case OPEN -> "Abierta";
            case CLOSED -> "Pagada";
            case CANCELLED -> "Cancelada";
        };
    }

    private static String methodLabel(AccountPayment payment) {
        PaymentMethod method = payment.getPaymentMethod();
        if (method == null) {
            return "—";
        }
        return switch (method) {
            case EFECTIVO -> "Efectivo";
            case YAPE -> "Yape";
            case MIXTO -> "Mixto (Yape " + money(payment.getYapeAmount()) + " + efectivo "
                    + money(payment.getCashAmount()) + ")";
        };
    }

}
