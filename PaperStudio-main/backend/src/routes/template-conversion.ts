import { FastifyInstance } from 'fastify'
import { convertWordToLaTeX, convertPDFToLaTeX } from '../services/template-converter.js'

export async function templateConversionRoutes(fastify: FastifyInstance) {
  // Convert Word/PDF to LaTeX template
  fastify.post('/convert-template', async (request, reply) => {
    try {
      const data = await request.file()
      
      if (!data) {
        reply.status(400).send({ error: 'No file uploaded' })
        return
      }
      
      // Validate file type
      const allowedTypes = [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'application/msword', // .doc
        'application/pdf',
      ]
      const allowedExtensions = ['.docx', '.doc', '.pdf']
      
      const fileName = data.filename
      const fileExt = fileName.toLowerCase().substring(fileName.lastIndexOf('.'))
      
      if (!allowedTypes.includes(data.mimetype) && !allowedExtensions.includes(fileExt.toLowerCase())) {
        reply.status(400).send({ 
          error: 'Invalid file type. Only Word (.docx, .doc) and PDF files are allowed.' 
        })
        return
      }
      
      // Read file buffer (consume stream first so data.fields is populated)
      const buffer = await data.toBuffer()
      
      // Check file size (max 50MB for conversion)
      const maxSize = 50 * 1024 * 1024 // 50MB
      if (buffer.length > maxSize) {
        reply.status(400).send({ error: 'File too large. Maximum size is 50MB.' })
        return
      }

      // Optional: use pdf2latex for full PDF→LaTeX (form field "convertPdfToLatex" = "true")
      const raw = (data as { fields?: Record<string, { value?: string } | string> }).fields?.convertPdfToLatex
      const usePdf2Latex = fileExt.toLowerCase() === '.pdf' && (
        (typeof raw === 'object' && raw?.value === 'true') || raw === 'true'
      )
      
      let result
      
      // Convert based on file type
      if (fileExt.toLowerCase() === '.pdf') {
        result = await convertPDFToLaTeX(buffer, fileName, { usePdf2Latex })
      } else {
        // Word document (.docx or .doc)
        result = await convertWordToLaTeX(buffer, fileName)
      }
      
      return {
        success: true,
        latexContent: result.latexContent,
        structure: result.structure,
        fileName: fileName,
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ 
        error: 'Conversion failed', 
        message: error.message,
        details: error.stack 
      })
    }
  })
}
