package controllers

// import (
// 	// "time"
// 	"example.com/pkm-app/config"
// 	"example.com/pkm-app/models"
// 	"net/http"
// 	"github.com/gin-gonic/gin"
// )

// func AddTagtoNote(c *gin.Context){
// 	var notetag models.NoteTag
// 	// noteId : c.paramsId("noteId")

// 	if err := c.ShouldBindJSON(&notetag); err != nil {
// 		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
// 		return
// 	}

// 	if err := config.DB.Create(&folder).Error; err != nil {
// 		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
// 		return
// 	}

// 	c.JSON(http.StatusCreated, gin.H{
// 		"message": "Folder berhasil dibuat",
// 		"folder":    folder,
// 	})
// }