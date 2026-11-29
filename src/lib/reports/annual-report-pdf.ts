//import functions from pdf-lib
import {
    PDFDocument,
    PDFPage,
    PDFFont,
    StandardFonts,
    rgb,
} from "pdf-lib";

//import the types for the report data
import { AnnualReportData } from "./types";


// define constants for page elements
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;

const MARGIN = 50;
const ROW_HEIGHT = 30;

// add the month names in Spanish for monthly summaries and popular months
const MONTH_NAMES = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
];

const COLORS = {
    green: rgb(92 / 255, 116 / 255, 87 / 255),
    darkGreen : rgb(33 / 255, 78 / 255, 52 / 255),
    orange: rgb(1, 177 / 255, 51 / 255),
    white: rgb(1, 1, 1),
};

//define types for PDF and table drawing

type PdfContext = {
    pdfDoc: PDFDocument;
    page: PDFPage;
    font: PDFFont;
    boldFont: PDFFont;
    y: number;
};

type TableColumn = {
    title: string;
    width: number;
};

type TableResult = {
    y: number;
};



//this is the main function that generates the annual report PDF
export async function generateAnnualReportPdf(
    data: AnnualReportData
): Promise<Uint8Array> {

    const pdfDoc = await PDFDocument.create();

    const font = await pdfDoc.embedFont(
        StandardFonts.Helvetica
    );

    const boldFont = await pdfDoc.embedFont(
        StandardFonts.HelveticaBold
    );

    const page = pdfDoc.addPage([
        PAGE_WIDTH,
        PAGE_HEIGHT,
    ]);

    const context: PdfContext = {
        pdfDoc,
        page,
        font,
        boldFont,
        y: PAGE_HEIGHT - MARGIN,
    };

    drawPageLines(context);

    // draw the cover page
    context.y = drawReportTitle(
        context.page,
        context.boldFont,
        data.year,
        context.y
    );

    // add the cover page
    addNewPage(context);

    context.y -= 20;

    context.y = drawSectionTitle(
        context.page,
        context.boldFont,
        "Productos más populares",
        context.y
    );

    //this section generates the popular products table


    // this makes sure the table fits on the page, otherwise it adds a new page

    ensureSpace(
        context,
        ROW_HEIGHT * 2
    );

    const popularTable =
        drawPopularProductsTable(
            context,
            context.font,
            context.boldFont,
            data,
            context.y
        );

    context.y = popularTable.y;

    context.y -= 34;

    //this section generates the monthly summaries tables

    ensureSpace(
        context,
        145
    );

    context.y = drawSectionTitle(
        context.page,
        context.boldFont,
        "Resumen por mes",
        context.y
    );


    drawMonthlySummaries(
        context,
        data
    );

    //this section generates the product summaries tables

    context.y -= 34;

    ensureSpace(
        context,
        170
    );

    context.y = drawSectionTitle(
        context.page,
        context.boldFont,
        "Resumen anual por producto",
        context.y
    );


    drawProductSummaries(
        context,
        data
    );

    //this section generates the process times table

    context.y -= 34;

    ensureSpace(
        context,
        120
    );

    context.y = drawSectionTitle(
        context.page,
        context.boldFont,
        "Tiempo por proceso",
        context.y
    );


    drawProcessTimes(
        context,
        data
    );

    //this section generates the delivery summary table

    context.y -= 34;

    ensureSpace(
        context,
        110
    );

    context.y = drawSectionTitle(
        context.page,
        context.boldFont,
        "Estado de entregas anuales",
        context.y
    );


    drawDeliverySummary(
        context,
        data
    );

    addPageNumbers(
        pdfDoc,
        font
    );


    return pdfDoc.save();
}


/*
All of these functions are helpers for drawing the PDF(new page, checking space, drawing tables, adding page numbers)
*/

function addNewPage(
    context: PdfContext
): void {

    context.page = context.pdfDoc.addPage([
        PAGE_WIDTH,
        PAGE_HEIGHT,
    ]);

    context.y = PAGE_HEIGHT - 100;

    drawPageLines(context);
}

function drawPageLines(
    context: PdfContext
): void {

    context.page.drawText("Reporte final anual", {
        x: MARGIN,
        y: PAGE_HEIGHT - 50,
        size: 10,
        font: context.font,
    });

    context.page.drawLine({
        start: { x: MARGIN, y: PAGE_HEIGHT - 70},
        end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 70},
        thickness: 1,
        color: COLORS.orange,
    });

    context.page.drawLine({
        start: { x: MARGIN, y: 45},
        end: { x: PAGE_WIDTH - MARGIN, y: 45},
        thickness: 1,
        color: COLORS.orange,
    });
}

function ensureSpace(
    context: PdfContext,
    requiredHeight: number
): void {

    if (
        context.y - requiredHeight <
        MARGIN
    ) {
        addNewPage(context);
    }
}


//if the product name is longer the row height will adjust dynamically
function getRowHeight(
    row: string[],
    columns: TableColumn[],
    font: PDFFont
): number {
    const lineHeight = 10;
    const padding = 5;

    const maxLines = Math.max(
        1,
        ...columns.map((column, i) =>
            wrapText(
                row[i] ?? "",
                font,
                9,
                column.width - padding * 2
            ).length
        )
    );

    return Math.max(
        ROW_HEIGHT,
        maxLines * lineHeight + padding * 2
    );
}

function addPageNumbers(
    pdfDoc: PDFDocument,
    font: PDFFont
): void {

    const pages = pdfDoc.getPages();

    pages.forEach((page, index) => {

        const pageNumber =
            `Página ${index + 1}`;

        const fontSize = 9;

        const textWidth =
            font.widthOfTextAtSize(
                pageNumber,
                fontSize
            );

        page.drawText(pageNumber, {
            x: (PAGE_WIDTH - textWidth - 50),
            y: 20,
            size: fontSize,
            font,
        });
    });
}



/*
This section is for the titles, headings, and sections of the report
*/

function drawReportTitle(
    page: PDFPage,
    boldFont: PDFFont,
    year: number,
    y: number
): number {

    const title = "Reporte final anual";
    const yearText = year.toString();
    const fontSize = 22;

    // Calculate the width of each line
    const titleWidth = boldFont.widthOfTextAtSize(title, fontSize);
    const yearWidth = boldFont.widthOfTextAtSize(yearText, fontSize);

    // Center horizontally
    const titleX = (PAGE_WIDTH - titleWidth) / 2;
    const yearX = (PAGE_WIDTH - yearWidth) / 2;

    // Center vertically
    const centerY = PAGE_HEIGHT / 2;

    page.drawText(title, {
        x: titleX,
        y: centerY + 15,
        size: fontSize,
        font: boldFont,
    });

    page.drawText(yearText, {
        x: yearX,
        y: centerY - 15,
        size: fontSize,
        font: boldFont,
    });

    return y - 30;
}


function drawSectionTitle(
    page: PDFPage,
    boldFont: PDFFont,
    title: string,
    y: number,
    size = 16,
    gapBelow = 18
): number {

    page.drawText(title, {
        x: MARGIN,
        y,
        size,
        font: boldFont,
    });

    return y - gapBelow;
}


/*
This section is for the specific tables in the report, such as popular products, 
monthly summaries, product summaries, process times, and delivery summary
*/

function drawPopularProductsTable(
    context: PdfContext,
    font: PDFFont,
    boldFont: PDFFont,
    data: AnnualReportData,
    startY: number
): TableResult {

    const columns: TableColumn[] = [
        { title: "Rango", width: 50 },
        { title: "Producto", width: 180 },
        { title: "Unidades vendidas/utilizadas", width: 90 },
        { title: "Ganancia", width: 90 },
        { title: "Gasto", width: 90 },
    ];

    const rows = data.popularProducts.map(
        (product) => [
            product.rank.toString(),
            product.product,
            product.unitsSold.toString(),
            "-",
            "-",
        ]
    );

    return drawTable(
        context,
        font,
        boldFont,
        columns,
        rows,
        startY,
        "No hay productos registrados"
    );
}

function drawMonthlySummaries(
    context: PdfContext,
    data: AnnualReportData
): void {

    for (const monthlySummary of data.monthlySummaries) {

        const monthName =
            MONTH_NAMES[monthlySummary.month - 1];

        //Spacing for the header, the table, and after the table

        const requiredHeight =
            30 + ROW_HEIGHT*2 + 20;

        ensureSpace(
            context,
            requiredHeight
        );

        // Month title
        context.y = drawSectionTitle(
            context.page,
            context.boldFont,
            monthName,
            context.y,
            12,
            15
        );

        const columns: TableColumn[] = [
            {
                title: "Rango",
                width: 60,
            },
            {
                title: "Producto",
                width: 280,
            },
            {
                title: "Unidades vendidas",
                width: 160,
            },
        ];

        const rows =
            monthlySummary.products.map(
                (product) => [
                    product.rank.toString(),
                    product.product,
                    product.unitsSold.toString(),
                ]
            );

        const table = drawTable(
            context,
            context.font,
            context.boldFont,
            columns,
            rows,
            context.y,
            "No hay productos durante este mes"
        );

        context.y = table.y - 32;
    }
}

function drawProductSummaries(
    context: PdfContext,
    data: AnnualReportData
): void {

    if(data.productSummaries.length === 0){
        ensureSpace(context, 50);
        
        context.page.drawText(
            "No hay productos registrados durante este año.",
            {
                x: MARGIN,
                y: context.y,
                size: 11,
                font: context.font,
                color: COLORS.darkGreen,
            }
        );

        context.y -= 30;
        return;
    }

    for (const product of data.productSummaries) {

        const requiredHeight =
            30 +
            ROW_HEIGHT*2 +
            45;

        ensureSpace(
            context,
            requiredHeight
        );

        // Product name
        context.y = drawSectionTitle(
            context.page,
            context.boldFont,
            product.product,
            context.y,
            12,
            15
        );

        const columns: TableColumn[] = [
            {
                title: "Variante",
                width: 180,
            },
            {
                title: "Presentación",
                width: 160,
            },
            {
                title: "Unidades vendidas",
                width: 160,
            },
        ];

        const rows = product.variants.map(
            (variant) => [
                variant.name,
                variant.presentation,
                variant.unitsSold.toString(),
            ]
        );

        const table = drawTable(
            context,
            context.font,
            context.boldFont,
            columns,
            rows,
            context.y,
            "No hay productos registrados"
        );

        context.y = table.y - 15;
        
        ensureSpace(context, 65);

        // Total units
        context.page.drawText(
            `Total de unidades: ${product.totalUnitsSold}`,
            {
                x: MARGIN,
                y: context.y,
                size: 10,
                font: context.boldFont,
            }
        );

        context.y -= 18;

        // Four most popular months
        const popularMonths =
            product.popularMonths
                .map(getMonthName)
                .join(", ");

        context.page.drawText(
            `Meses más populares: ${
                popularMonths || "-"
            }`,
            {
                x: MARGIN,
                y: context.y,
                size: 10,
                font: context.font,
            }
        );

        context.y -= 30;
    }
}

function drawProcessTimes(
    context: PdfContext,
    data: AnnualReportData
): void {

    const columns: TableColumn[] = [
        {
            title: "Proceso",
            width: 152,
        },
        {
            title: "Tiempo esperado",
            width: 90,
        },
        {
            title: "Tiempo real",
            width: 90,
        },
        {
            title: "Tiempo muerto",
            width: 90,
        },
        {
            title: "% real vs. esperado",
            width: 90,
        },
    ];

    const rows = data.processTimes.map(
        (process) => [
            process.process,
            `${process.expectedMinutes} min`,
            `${process.actualMinutes} min`,
            `${process.deadMinutes} min`,
            process.expectedMinutes > 0 ? `${process.timePercent}%` : "-",
        ]
    );

    ensureSpace(
        context,
        ROW_HEIGHT*2
    );

    const table = drawTable(
        context,
        context.font,
        context.boldFont,
        columns,
        rows,
        context.y,
        "No hay procesos registrados"
    );

    context.y = table.y;
}

function drawDeliverySummary(
    context: PdfContext,
    data: AnnualReportData
): void {

    const columns: TableColumn[] = [
        {
            title: "Producto",
            width: 180,
        },
        {
            title: "Por correo",
            width: 65,
        },
        {
            title: "Personal",
            width: 65,
        },
        {
            title: "Por entrega",
            width: 65,
        },
        {
            title: "Cancelado",
            width: 65,
        },
        {
            title: "Entregas totales",
            width: 60,
        },
    ];

    const rows = data.deliverySummary.map(
        (product) => [
            product.product,
            product.mail.toString(),
            product.personal.toString(),
            product.consignment.toString(),
            product.cancelled.toString(),
            product.totalDeliveries.toString(),
        ]
    );

    ensureSpace(
        context,
        ROW_HEIGHT*2
    );

    const table = drawTable(
        context,
        context.font,
        context.boldFont,
        columns,
        rows,
        context.y,
        "No hay entregas registradas"
    );

    context.y = table.y;
}

/*
    This section is for helper more helper functions used in the report generation, such as wrapping text, drawing tables, and drawing cells
*/

function getMonthName(month: number): string {
    return MONTH_NAMES[month - 1] ?? "";
}

function wrapText(
    text: string,
    font: PDFFont,
    fontSize: number,
    maxWidth: number
): string[] {

    const words = text.split(" ");
    const lines: string[] = [];

    let currentLine = "";

    for (const word of words) {
        const testLine =
            currentLine.length === 0
                ? word
                : `${currentLine} ${word}`;

        const width =
            font.widthOfTextAtSize(
                testLine,
                fontSize
            );

        if (width <= maxWidth) {
            currentLine = testLine;
        } else {
            if (currentLine.length > 0) {
                lines.push(currentLine);
            }

            currentLine = word;
        }
    }

    if (currentLine.length > 0) {
        lines.push(currentLine);
    }

    return lines;
}

function drawTable(
    context: PdfContext,
    font: PDFFont,
    boldFont: PDFFont,
    columns: TableColumn[],
    rows: string[][],
    startY: number,
    emptyMessage?: string
): TableResult {

    let y = startY;
    const drawHeader = () => {
        let x = MARGIN;

        // Header row
        for (const column of columns) {

            drawCell(
                context.page,
                column.title,
                x,
                y,
                column.width,
                ROW_HEIGHT,
                boldFont,
                COLORS.green,
                COLORS.white
            );

            x += column.width;
        }

        y -= ROW_HEIGHT;
    };

    if(y - ROW_HEIGHT<MARGIN){
        addNewPage(context);
        y = context.y;
    }

    drawHeader();

    if (rows.length === 0 && emptyMessage) {

    const totalWidth =
        columns.reduce(
            (sum, column) =>
                sum + column.width,
            0
        );
    
        if(y - ROW_HEIGHT< MARGIN){
            addNewPage(context);
            y = context.y;
            drawHeader();
        }

    drawCell(
        context.page,
        emptyMessage,
        MARGIN,
        y,
        totalWidth,
        ROW_HEIGHT,
        font,
        COLORS.darkGreen,
        COLORS.white
    );

    y -= ROW_HEIGHT;

    return { y };
    }

    // Data rows
    for (const row of rows) {
        const rowHeight = getRowHeight(row, columns, font)

        if(y-rowHeight < MARGIN){
            addNewPage(context);
            y = context.y;

            drawHeader();
        }

        let x = MARGIN;

        for (let i = 0; i < columns.length; i++) {

            drawCell(
                context.page,
                row[i] ?? "",
                x,
                y,
                columns[i].width,
                rowHeight,
                font
            );

            x += columns[i].width;
        }

        y -= rowHeight;
    }

    return { y };
}


function drawCell(
    page: PDFPage,
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    font: PDFFont,
    backgroundColor?: ReturnType<typeof rgb>,
    textColor?: ReturnType<typeof rgb>
): void {

    const fontSize = 9;
    const padding = 5;
    const lineHeight = 10;

    page.drawRectangle({
        x,
        y: y - height,
        width,
        height,
        borderWidth: 1,
        borderColor: rgb(0, 0, 0),
        color: backgroundColor,
    });

    const lines = wrapText(
        text,
        font,
        fontSize,
        width - padding * 2
    );

    let textY = y - 11;

    for (const line of lines) {

        page.drawText(line, {
            x: x + padding,
            y: textY,
            size: fontSize,
            font,
            color: textColor,
        });

        textY -= lineHeight;
    }
}